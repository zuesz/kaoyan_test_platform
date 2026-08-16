"""Question bank import API - batch import from Excel/CSV."""
import csv
import io
import json
import uuid
import zipfile
import re
from typing import Optional
from xml.etree import ElementTree as ET

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User, UserRole
from app.models.question import Question
from app.models.subject import Subject, KnowledgePoint


router = APIRouter(prefix="/admin/questions", tags=["Admin Question Import"])


# ─── Type / Difficulty mapping ────────────────────────────────────────────────

QUESTION_TYPE_MAP = {
    # Single choice
    "单选": "single_choice",
    "single_choice": "single_choice",
    "single choice": "single_choice",
    "singlechoice": "single_choice",
    # Multiple choice
    "多选": "multiple_choice",
    "multiple_choice": "multiple_choice",
    "multiple choice": "multiple_choice",
    "multiplechoice": "multiple_choice",
    # True/False
    "判断": "true_false",
    "true_false": "true_false",
    "true false": "true_false",
    "truefalse": "true_false",
    "判断题": "true_false",
    # Blank fill
    "填空": "blank",
    "blank_fill": "blank",
    "blank fill": "blank",
    "填空题": "blank",
    # Short answer
    "简答": "short_answer",
    "short_answer": "short_answer",
    "short answer": "short_answer",
    "简答题": "short_answer",
    # Essay
    "论述": "essay",
    "essay": "essay",
    "论述题": "essay",
}

DIFFICULTY_MAP = {
    "简单": "easy",
    "easy": "easy",
    "容易": "easy",
    "一般": "medium",
    "中等": "medium",
    "medium": "medium",
    "困难": "hard",
    "难": "hard",
    "hard": "hard",
}

# Header synonyms for flexible parsing
HEADER_CN = ["科目", "题型", "难度", "题干", "选项(A/B/C/D/E)", "答案", "解析", "知识点名称", "来源", "年份"]
HEADER_EN = ["subject", "type", "difficulty", "content", "options", "answer", "analysis", "knowledge_point", "source", "year"]

HEADER_FIELD_MAP = {
    # CN
    "科目": "subject",
    "题型": "type",
    "难度": "difficulty",
    "题干": "content",
    "选项(a/b/c/d/e)": "options",
    "选项(a/b/c/d)": "options",
    "选项": "options",
    "答案": "answer",
    "解析": "analysis",
    "知识点名称": "knowledge_point",
    "知识点": "knowledge_point",
    "来源": "source",
    "年份": "year",
    "来源": "source",
    # EN
    "subject": "subject",
    "question_type": "type",
    "type": "type",
    "difficulty": "difficulty",
    "content": "content",
    "question_content": "content",
    "options": "options",
    "choice": "options",
    "choices": "options",
    "answer": "answer",
    "correct_answer": "answer",
    "correct": "answer",
    "analysis": "analysis",
    "explanation": "analysis",
    "解析": "analysis",
    "knowledge_point": "knowledge_point",
    "knowledge": "knowledge_point",
    "kp_name": "knowledge_point",
    "source": "source",
    "year": "year",
    "exam_year": "year",
}


# ─── Admin guard ───────────────────────────────────────────────────────────────

def require_admin(user: User) -> None:
    if user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")


# ─── Answer normalisation ──────────────────────────────────────────────────────

def parse_answer(raw: str, qtype: str) -> str:
    """Normalise answer string per question type."""
    if not raw or not raw.strip():
        return ""

    raw = raw.strip()

    if qtype == "single_choice":
        # First letter character
        m = re.search(r'[A-Za-z]', raw)
        return m.group(0).upper() if m else raw.upper()

    if qtype == "true_false":
        t = raw.lower()
        if t in ("true", "t", "正确", "对", "√", "v", "1", "yes", "是"):
            return "true"
        if t in ("false", "f", "错误", "错", "×", "0", "no", "否"):
            return "false"
        return raw

    if qtype == "multiple_choice":
        # Extract all letters
        letters = re.findall(r'[A-Za-z]', raw)
        return ",".join([c.upper() for c in letters])

    if qtype in ("blank", "short_answer", "essay"):
        # JSON already
        try:
            parsed = json.loads(raw)
            return json.dumps(parsed, ensure_ascii=False)
        except Exception:
            # Wrap as simple text answer
            return json.dumps({"text": raw, "total_points": 10}, ensure_ascii=False)

    return raw


def parse_blank_answer(raw: str) -> str:
    """Parse blank-fill answer into standard JSON."""
    if not raw or not raw.strip():
        return json.dumps({"answers": [], "tolerance": None, "unit": None, "case_sensitive": False, "points": 0}, ensure_ascii=False)

    try:
        obj = json.loads(raw)
        return json.dumps(obj, ensure_ascii=False)
    except Exception:
        pass

    # Parse "8, 8.0" style
    parts = [p.strip() for p in raw.split(",")]
    answers = []
    unit = None
    for p in parts:
        m = re.match(r'^([\d.]+)\s*([^\d\s]*)$', p)
        if m:
            answers.append(m.group(1))
            if m.group(2):
                unit = m.group(2)
        else:
            answers.append(p)

    return json.dumps({
        "answers": answers,
        "tolerance": None,
        "unit": unit,
        "case_sensitive": False,
        "points": 4
    }, ensure_ascii=False)


def parse_short_answer(raw: str) -> str:
    """Parse short-answer / essay answer into standard JSON rubric."""
    if not raw or not raw.strip():
        return json.dumps({"rubric": [], "total_points": 10, "case_sensitive": False, "partial_credit": True}, ensure_ascii=False)

    try:
        obj = json.loads(raw)
        return json.dumps(obj, ensure_ascii=False)
    except Exception:
        pass

    # Wrap raw text as simple rubric
    keywords = [kw.strip() for kw in re.split(r'[,，;；\n]+', raw) if kw.strip()]
    rubric = [{"keyword": kw, "points": 1} for kw in keywords[:10]]
    return json.dumps({
        "rubric": rubric,
        "total_points": 10,
        "case_sensitive": False,
        "partial_credit": True
    }, ensure_ascii=False)


def parse_options(raw: str) -> Optional[dict]:
    """Parse options string into dict {A: ..., B: ..., ...}."""
    if not raw or not raw.strip():
        return None

    result = {}
    lines = re.split(r'[\n\r]+', raw)
    for line in lines:
        line = line.strip()
        if not line:
            continue
        # "A.xxx" or "A、xxx" or "A: xxx"
        m = re.match(r'^([A-Za-z])[.、:：]\s*(.+)', line)
        if m:
            result[m.group(1).upper()] = m.group(2).strip()
        else:
            # Try "A xxx" where xxx doesn't start with another letter+dot
            m2 = re.match(r'^([A-Za-z])\s+(.+)', line)
            if m2:
                result[m2.group(1).upper()] = m2.group(2).strip()
    return result if result else None


# ─── Row-level parser ─────────────────────────────────────────────────────────

def normalise_type(raw: str) -> Optional[str]:
    if not raw:
        return None
    key = raw.strip().lower().replace(" ", "_").replace("-", "_")
    return QUESTION_TYPE_MAP.get(key)


def normalise_difficulty(raw: str) -> str:
    if not raw:
        return "medium"
    key = raw.strip().lower()
    return DIFFICULTY_MAP.get(key, "medium")


def parse_row(row: dict, subject_map: dict, kp_map: dict, type_map: dict, diff_map: dict) -> tuple[Optional[dict], Optional[str]]:
    """Parse one row dict into a Question-ready dict or return error message."""
    raw_type = row.get("type", "")
    qtype = normalise_type(raw_type)
    if not qtype:
        return None, f"题型 '{raw_type}' 无法识别，已跳过"

    difficulty = diff_map.get(row.get("difficulty", ""), "medium")

    subject_name = row.get("subject", "")
    subject_id = subject_map.get(subject_name)
    if not subject_id:
        return None, f"科目 '{subject_name}' 找不到对应 subject_id，跳过整行"

    kp_name = row.get("knowledge_point", "")
    knowledge_point_id = kp_map.get(kp_name)

    raw_answer = row.get("answer", "")
    if qtype == "blank":
        answer = parse_blank_answer(raw_answer)
    elif qtype in ("short_answer", "essay"):
        answer = parse_short_answer(raw_answer)
    else:
        answer = parse_answer(raw_answer, qtype)

    options = parse_options(row.get("options", ""))

    parsed = {
        "subject_id": subject_id,
        "knowledge_point_id": knowledge_point_id,
        "type": qtype,
        "difficulty": difficulty,
        "content": row.get("content", "").strip(),
        "options": options,
        "answer": answer,
        "analysis": row.get("analysis", "").strip() or None,
        "source": row.get("source", "").strip() or None,
        "year": _parse_year(row.get("year", "")),
    }

    # Basic validation
    if not parsed["content"]:
        return None, "题干为空，跳过"

    return parsed, None


def _parse_year(raw: str) -> Optional[int]:
    if not raw:
        return None
    try:
        return int(float(str(raw).strip()))
    except Exception:
        return None


# ─── Excel parser (no pandas/openpyxl) ────────────────────────────────────────

def parse_xlsx(file_bytes: bytes) -> list[dict]:
    """Parse .xlsx file bytes → list of row dicts (header → column name mapping)."""
    rows = []
    ns = {"main": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}

    with zipfile.ZipFile(io.BytesIO(file_bytes)) as zf:
        # Read shared strings
        shared_strings = []
        if "xl/sharedStrings.xml" in zf.namelist():
            with zf.open("xl/sharedStrings.xml") as f:
                tree = ET.parse(f)
                root = tree.getroot()
                for si in root.findall("main:si", ns):
                    texts = []
                    for t in si.iter(f"{{{ns['main']}}}t"):
                        if t.text:
                            texts.append(t.text)
                    shared_strings.append("".join(texts))

        # Read first sheet
        # Determine which sheet is sheet1
        sheet_files = [n for n in zf.namelist() if re.match(r'xl/worksheets/sheet\d+\.xml', n)]
        sheet_files.sort(key=lambda n: int(re.search(r'\d+', n).group()))

        for sheet_path in sheet_files:
            with zf.open(sheet_path) as f:
                tree = ET.parse(f)
                root = tree.getroot()

            sheet_data = root.find(f"{{{ns['main']}}}sheetData")
            if sheet_data is None:
                continue

            header = None
            for row_el in sheet_data.findall(f"{{{ns['main']}}}row"):
                cells = []
                for c in row_el.findall(f"{{{ns['main']}}}c"):
                    t_attr = c.get("t", "")
                    v_el = c.find(f"{{{ns['main']}}}v")
                    if t_attr == "inlineStr":
                        # inline string: <c t="inlineStr"><is><t>text</t></is></c>
                        is_el = c.find(f"{{{ns['main']}}}is")
                        if is_el is not None:
                            t_el = is_el.find(f"{{{ns['main']}}}t")
                            cells.append(t_el.text if t_el is not None and t_el.text else "")
                        else:
                            cells.append("")
                    elif v_el is None or v_el.text is None:
                        cells.append("")
                    elif t_attr == "s":
                        cells.append(shared_strings[int(v_el.text)])
                    else:
                        cells.append(v_el.text)

                if header is None:
                    # First row is header
                    header = _normalise_header(cells)
                    continue

                if any(c.strip() for c in cells):
                    row_dict = dict(zip(header, cells))
                    rows.append(row_dict)

            break  # Only first sheet

    return rows


def _normalise_header(cells: list[str]) -> list[str]:
    """Map raw header cells to canonical field names."""
    result = []
    for cell in cells:
        key = cell.strip().lower().replace(" ", "_").replace("-", "_")
        mapped = HEADER_FIELD_MAP.get(key, key)
        result.append(mapped)
    return result


# ─── CSV parser ────────────────────────────────────────────────────────────────

def parse_csv(file_bytes: bytes) -> list[dict]:
    """Parse CSV file bytes → list of row dicts."""
    # Try UTF-8 first, fall back to GBK
    for encoding in ("utf-8", "utf-8-sig", "gbk", "gb2312"):
        try:
            text = file_bytes.decode(encoding)
            break
        except Exception:
            continue
    else:
        text = file_bytes.decode("utf-8", errors="replace")

    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return []

    header = _normalise_header(rows[0])
    result = []
    for row in rows[1:]:
        if len(row) < len(header):
            row += [""] * (len(header) - len(row))
        if any(c.strip() for c in row):
            result.append(dict(zip(header, row)))
    return result


# ─── Core import logic ─────────────────────────────────────────────────────────

async def _do_import(
    parsed_rows: list[dict],
    subject_id_filter: Optional[str],
    db: AsyncSession,
) -> dict:
    created = 0
    updated = 0
    skipped = 0
    errors = []

    # Load subjects & build maps
    result = await db.execute(select(Subject))
    subjects = result.scalars().all()
    subject_map = {s.name: s.id for s in subjects}
    if subject_id_filter:
        subject_map = {k: v for k, v in subject_map.items() if v == subject_id_filter}

    result = await db.execute(select(KnowledgePoint))
    kps = result.scalars().all()
    kp_map = {kp.name: kp.id for kp in kps}

    # Pre-build type/difficulty maps (inverse of constants for fast lookup)
    type_inv = QUESTION_TYPE_MAP  # already lower-case keys
    diff_inv = DIFFICULTY_MAP

    for idx, raw_row in enumerate(parsed_rows, start=2):
        parsed, err = parse_row(raw_row, subject_map, kp_map, type_inv, diff_inv)
        if err:
            errors.append({"row": idx, "message": err})
            skipped += 1
            continue
        if not parsed:
            errors.append({"row": idx, "message": "解析失败，跳过"})
            skipped += 1
            continue

        # Check for duplicate by content + subject + type
        dup_result = await db.execute(
            select(Question).where(
                Question.subject_id == parsed["subject_id"],
                Question.content == parsed["content"],
                Question.type == parsed["type"],
            )
        )
        existing = dup_result.scalar_one_or_none()

        if existing:
            # Update fields
            for field in ("difficulty", "options", "answer", "analysis", "source", "year", "knowledge_point_id"):
                setattr(existing, field, parsed[field])
            existing.updated_at = __import__("datetime").datetime.utcnow()
            updated += 1
        else:
            new_q = Question(
                id=str(uuid.uuid4()),
                subject_id=parsed["subject_id"],
                knowledge_point_id=parsed["knowledge_point_id"],
                type=parsed["type"],
                difficulty=parsed["difficulty"],
                content=parsed["content"],
                options=parsed["options"],
                answer=parsed["answer"],
                analysis=parsed["analysis"],
                source=parsed["source"],
                year=parsed["year"],
            )
            db.add(new_q)
            created += 1

    await db.commit()
    return {"created": created, "updated": updated, "skipped": skipped, "errors": errors}


# ─── Routes ────────────────────────────────────────────────────────────────────

@router.post("/import")
async def import_questions(
    file: UploadFile = File(...),
    subject_id: Optional[str] = Query(None, description="按科目 ID 过滤导入"),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """
    批量导入题库。
    支持 .xlsx / .xls / .csv 格式。
    表头支持中英文两套格式。
    """
    require_admin(current_user)

    if not file.filename:
        raise HTTPException(status_code=400, detail="未提供文件")

    ext = file.filename.lower().split(".")[-1]
    if ext not in ("xlsx", "xls", "csv"):
        raise HTTPException(status_code=400, detail="只支持 .xlsx / .xls / .csv 文件")

    file_bytes = await file.read()

    try:
        if ext in ("xlsx", "xls"):
            rows = parse_xlsx(file_bytes)
        else:
            rows = parse_csv(file_bytes)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"文件解析失败: {str(e)}")

    if not rows:
        raise HTTPException(status_code=400, detail="文件中未找到有效数据行")

    return await _do_import(rows, subject_id, db)


@router.post("/preview")
async def preview_questions(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """
    预览导入数据（仅解析不入库），返回前 10 行及字段映射说明。
    """
    require_admin(current_user)

    if not file.filename:
        raise HTTPException(status_code=400, detail="未提供文件")

    ext = file.filename.lower().split(".")[-1]
    if ext not in ("xlsx", "xls", "csv"):
        raise HTTPException(status_code=400, detail="只支持 .xlsx / .xls / .csv 文件")

    file_bytes = await file.read()

    try:
        if ext in ("xlsx", "xls"):
            all_rows = parse_xlsx(file_bytes)
        else:
            all_rows = parse_csv(file_bytes)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"文件解析失败: {str(e)}")

    total_rows = len(all_rows)
    preview_rows = all_rows[:10]

    # Show canonical header names
    sample_header = list(preview_rows[0].keys()) if preview_rows else []

    parsed_preview = []
    for i, row in enumerate(preview_rows, start=1):
        parsed_preview.append({
            "row_num": i,
            "raw": row,
            "canonical_fields": {k: v for k, v in row.items()},
        })

    return {
        "total_rows": total_rows,
        "preview_rows": parsed_preview,
        "columns": sample_header,
        "header_hint": "支持表头: 科目/题型/难度/题干/选项/答案/解析/知识点名称/来源/年份 (中文) 或 subject/type/difficulty/content/options/answer/analysis/knowledge_point/source/year (英文)",
    }


@router.get("/template")
async def download_template(
    current_user: User = Depends(get_current_active_user),
):
    """
    下载题库导入模板 Excel 文件（.xlsx）。
    """
    require_admin(current_user)

    import os
    template_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
        "import_template.xlsx",
    )

    if not os.path.exists(template_path):
        _generate_template(template_path)

    return FileResponse(
        template_path,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename="题库导入模板.xlsx",
    )


# ─── Template generation (pure stdlib xlsx writer) ────────────────────────────

def _generate_template(output_path: str) -> None:
    """Generate a simple .xlsx template using zipfile + XML (no openpyxl)."""
    import os
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    header_cn = ["科目", "题型", "难度", "题干", "选项(A/B/C/D/E)", "答案", "解析", "知识点名称", "来源", "年份"]
    # Sample rows (using English header to show both formats are accepted)
    sample_rows = [
        {
            "科目": "考研政治",
            "题型": "单选",
            "难度": "简单",
            "题干": "马克思主义哲学研究的对象是（ ）。",
            "选项(A/B/C/D/E)": "A.物质和意识的关系\nB.认识与实践的关系\nC.哲学的基本问题\nD.自然、社会和思维发展的最一般规律",
            "答案": "D",
            "解析": "马克思主义哲学研究对象是自然、社会和思维发展的最一般规律。",
            "知识点名称": "马克思主义哲学概述",
            "来源": "考研真题",
            "年份": "2024",
        },
        {
            "科目": "考研英语",
            "题型": "多选",
            "难度": "中等",
            "题干": "以下哪些属于英语从句类型？（多选）",
            "选项(A/B/C/D/E)": "A.定语从句\nB.状语从句\nC.名词性从句\nD.感叹从句",
            "答案": "A,B,C",
            "解析": "英语从句包括定语从句、状语从句和名词性从句。",
            "知识点名称": "从句类型",
            "来源": "考研真题",
            "年份": "2024",
        },
        {
            "科目": "考研数学",
            "题型": "填空",
            "难度": "中等",
            "题干": "设函数 f(x) = x²，求 ∫₀¹ f(x)dx = ______ 。",
            "选项(A/B/C/D/E)": "",
            "答案": '{"answers":["1/3","0.333"],"tolerance":0.01,"unit":"","case_sensitive":false,"points":4}',
            "解析": "∫₀¹ x² dx = [x³/3]₀¹ = 1/3",
            "知识点名称": "定积分",
            "来源": "考研真题",
            "年份": "2024",
        },
    ]

    # Build shared strings
    all_strings = []
    str_index = {}

    def get_str_idx(s: str) -> int:
        if s not in str_index:
            str_index[s] = len(all_strings)
            all_strings.append(s)
        return str_index[s]

    # Collect all strings
    for h in header_cn:
        get_str_idx(h)
    for row in sample_rows:
        for v in row.values():
            get_str_idx(str(v))

    # Build sheet rows
    def cell_xml(col_idx: int, row_idx: int, value: str, is_str: bool = True) -> str:
        col_letter = _col_letter(col_idx)
        ref = f"{col_letter}{row_idx}"
        if is_str and value:
            s_idx = get_str_idx(value)
            return f'<c r="{ref}" t="s"><v>{s_idx}</v></c>'
        return f'<c r="{ref}"><v>{value}</v></c>'

    def _col_letter(n: int) -> str:
        result = ""
        while n >= 0:
            result = chr(ord('A') + n % 26) + result
            n = n // 26 - 1
        return result

    rows_xml = ""
    # Header row
    row_xml = "<row r=\"1\">"
    for ci, h in enumerate(header_cn, start=1):
        row_xml += cell_xml(ci, 1, h)
    row_xml += "</row>"
    rows_xml += row_xml

    for ri, sample in enumerate(sample_rows, start=2):
        row_xml = f'<row r="{ri}">'
        for ci, h in enumerate(header_cn, start=1):
            val = str(sample.get(h, ""))
            row_xml += cell_xml(ci, ri, val)
        row_xml += "</row>"
        rows_xml += row_xml

    # Shared strings XML
    ss_items = "".join(
        f"<si><t xml:space=\"preserve\">{_escape_xml(s)}</t></si>" for s in all_strings
    )
    ss_xml = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="{len(all_strings)}" uniqueCount="{len(all_strings)}">{ss_items}</sst>'

    # Sheet XML
    sheet_xml = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>{rows_xml}</sheetData>
</worksheet>'''

    # Workbook XML
    wb_xml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="题库导入" sheetId="1" r:id="rId1"/></sheets>
</workbook>'''

    wb_rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>'''

    rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>'''

    ct = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
</Types>'''

    import zipfile as zf_module
    with zf_module.ZipFile(output_path, "w", compression=zf_module.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", ct)
        zf.writestr("_rels/.rels", rels)
        zf.writestr("xl/workbook.xml", wb_xml)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels)
        zf.writestr("xl/worksheets/sheet1.xml", sheet_xml)
        zf.writestr("xl/sharedStrings.xml", ss_xml)


def _escape_xml(s: str) -> str:
    return (s.replace("&", "&amp;")
             .replace("<", "&lt;")
             .replace(">", "&gt;")
             .replace('"', "&quot;"))

"""""""鑰冪爺娴嬭瘯骞冲彴 - OCR 鏈嶅姟
鎷嶇収涓婁紶璇嗗埆鍔熻兘""""""""""import base64
import io
import httpx
import logging
from typing import Dict, List, Optional
from dataclasses import dataclass
from PIL import Image

logger = logging.getLogger(__name__)

@dataclass
class OcrResult:"""""""OCR 璇嗗埆缁撴灉"""""""text: str
    confidence: float
    bounding_box: Dict  # 杈圭晫妗?    parsed_questions: List[Dict]  # 瑙瀽鍑虹殑棰樼洰

class OcrService:"""""""OCR 鏈嶅姟锛堟敮鎸佸绉嶅悗绔級"""""""def __init__(self):
        self.mode =""""tesseract""""# 榛樿浣跨敤 tesseract.js锛堝墠绔級
        self.paddle_url =""""http://localhost:8001/predict""""# PaddleOCR 绔彛
    
    async def recognize(self, image_data: str, language: str =""""chi_sim+eng") -> OcrResult:
        """""""璇嗗埆鍥剧墖涓殑鏂囧瓧
        
        Args:
            image_data: base64 缂栫爜鐨勫浘鐗囨暟鎹垨 URL
            language: 璇嗗埆璇""""""""""if self.mode ==""""tesseract":
            return await self._recognize_tesseract(image_data)
        elif self.mode == "paddle":
            return await self._recognize_paddle(image_data, language)
        else:
            raise ValueError(f"鏈煡鐨?OCR 妯紡: {self.mode}")
    
    async def _recognize_tesseract(self, image_data: str) -> OcrResult:
        """""""Tesseract 妯紡锛堢敤浜?MVP锛屽墠绔疄鐜帮級
        杩斿洖璇嗗埆鎻愮锛屽疄闄呰瘑鍒敱鍓嶇 tesseract.js 瀹屾垚""""""""""# 妫鏌槸鍚槸 base64 鏁版嵁
        if image_data.startswith(""""data:image"):
            # 鎻愬彇 base64 閮垎
            image_data = image_data.split(",")[1]
        
        try:
            # 灏濊瘯瑙爜楠岃瘉鏍煎紡
            decoded = base64.b64decode(image_data)
            image = Image.open(io.BytesIO(decoded))
            
            return OcrResult(
                text="[Tesseract 鍓嶇璇嗗埆妯紡]",
                confidence=0.95,
                bounding_box={"width": image.width, "height": image.height},
                parsed_questions=[],
            )
        except Exception as e:
            logger.error(f"Tesseract 棰勫鐞嗗璐? {e}")
            raise
    
    async def _recognize_paddle(self, image_data: str, language: str) -> OcrResult:
        """""""PaddleOCR 妯紡锛堢敓浜幆澧冿級
        璋冪敤鏈湴 PaddleOCR 鏈嶅姟""""""""""try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    self.paddle_url,
                    json={""""images": [image_data],
                        "lang": language,
                    }
                )
                
                if response.status_code != 200:
                    raise Exception(f"PaddleOCR 鏈嶅姟閿欒: {response.status_code}")
                
                result = response.json()
                return self._parse_paddle_result(result)
        except httpx.ConnectError:
            logger.warning("PaddleOCR 鏈嶅姟鏈惎鍔紝鍒囨崲鍒?Tesseract 妯紡")
            self.mode = "tesseract""""return await self._recognize_tesseract(image_data)
    
    def _parse_paddle_result(self, result: Dict) -> OcrResult:"""""""瑙瀽 PaddleOCR 杩斿洖缁撴灉"""""""boxes = result.get(""""result", [])
        
        if not boxes:
            return OcrResult(
                text=",
                confidence=0.0,
                bounding_box={},
                parsed_questions=[],
            )
        
        # 鍚堝苟鎵鏈夋枃瀛?        all_text = "\n".join([box.get("text", ") for box in boxes])
        
        # 璁畻骞冲潎缃俊搴?        confidences = [box.get("confidence", 0) for box in boxes]
        avg_confidence = sum(confidences) / len(confidences) if confidences else 0
        
        return OcrResult(
            text=all_text,
            confidence=avg_confidence,
            bounding_box={"count": len(boxes)},
            parsed_questions=self._parse_questions_from_text(all_text),
        )
    
    def _parse_questions_from_text(self, text: str) -> List[Dict]:
        """"浠庤瘑鍒枃瀛椾腑瑙瀽棰樼洰"""""""import re
        
        questions = []
        
        # 鎸夐鍙峰垎鍓?        pattern = r'(\d+)[.銆乚(.+?)(?=\d+[.銆乚|$)'
        matches = re.finditer(pattern, text, re.DOTALL)
        
        for match in matches:
            question_num = match.group(1)
            content = match.group(2).strip()
            
            questions.append({""""number": int(question_num),
                "raw_text": content,
                "type": self._guess_question_type(content),
            })
        
        return questions
    
    def _guess_question_type(self, text: str) -> str:
        """"鐚滄祴棰樼洰绫诲瀷"""""""if""""A.""""in text or""""B.""""in text:
            if""""锛堝閫? in text or "澶氶? in text:
                return "multi_choice""""return""""choice""""if""""______""""in text or""""____""""in text:
            return""""fill_blank""""if""""姝""""in text and""""閿欒""""in text:
            return""""true_false""""if len(text) > 200:
            return""""calculation""""return""""unknown""""class QuestionMatchService:"""""""棰樼洰鍖归厤鏈嶅姟 - 鏍规嵁 OCR 缁撴灉鍖归厤宸叉湁棰樺簱"""""""def __init__(self):
        self.match_threshold = 0.75  # 鍖归厤闃堝?    
    async def find_similar(
        self, 
        stem: str, 
        options: List[str] = None,
        top_k: int = 5
    ) -> List[Dict]:""""""""""鍦搴撲腑鏌壘鐩镐技棰樼洰
        
        Args:
            stem: 棰樺共
            options: 閫夐鍒楄
            top_k: 杩斿洖鍓?k 涓粨鏋?        
        Returns:
            鐩镐技棰樼洰鍒楄""""""""""# TODO: 浣跨敤 pgvector 璇箟鎼滅储
        # 瀹為檯瀹炵幇闇瑕佽皟鐢暟鎹簱鏌
        
        # 妯嫙杩斿洖缁撴灉
        return [
            {""""question_id": f"q_{i}",
                "stem": f"鐩镐技棰樼洰 {i}",
                "similarity": 0.9 - i * 0.05,
                "source": "棰樺簱",
            }
            for i in range(top_k)
        ]
    
    def calculate_similarity(self, text1: str, text2: str) -> float:
        """"璁畻涓釜鏂囨湰鐨勭浉浼煎害锛堢畝鍗曞疄鐜帮級""""
        # TODO: 浣跨敤鏇撮珮绾殑鏂囨湰鐩镐技搴畻娉?        # 濡?TF-IDF, Jaccard, 缂栬緫璺濈绛?        
        text1_set = set(text1.lower())
        text2_set = set(text2.lower())
        
        if not text1_set or not text2_set:
            return 0.0
        
        intersection = len(text1_set & text2_set)
        union = len(text1_set | text2_set)
        
        return intersection / union if union > 0 else 0.0

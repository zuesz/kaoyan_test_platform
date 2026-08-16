# -*- coding: utf-8 -*-
"""重写 PracticePage.tsx 的选项区：用 if-return 代替嵌套三元"""
with open("client/src/pages/PracticePage.tsx", "r", encoding="utf-8") as f:
    content = f.read()

# 需要替换的区间：从 "选项区（单选题/多选题/判断题）" 注释 到 "导航按钮" 注释之前
# 找到这两个标记的起始位置
old_section = '        {/* ── 选项区（单选题/多选题/判断题）───────────── */}\n'
idx_old_start = content.find(old_section)
if idx_old_start == -1:
    print("ERROR: old start marker not found")
    exit(1)

# 找 "导航按钮" 注释的精确位置（下一个该注释出现的位置）
next_nav = content.find('        {/* ── 导航按钮', idx_old_start + 10)
if next_nav == -1:
    print("ERROR: nav marker not found")
    exit(1)

old_text = content[idx_old_start:next_nav]

new_text = '''        {/* ── 选项区（单选 / 多选 / 判断）───────────────── */}
        {isMulti && (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ color: 'text.secondary', mb: 1 }}>
                多选题（可多选）
              </FormLabel>
              <FormGroup>
                {(currentQuestion.options || []).map(opt => {
                  const checked = (currentAnswer as string[] || []).includes(opt.key)
                  return (
                    <FormControlLabel
                      key={opt.key}
                      control={
                        <Checkbox
                          checked={checked}
                          onChange={() => handleMultiSelect(currentQuestion.id, opt.key)}
                        />
                      }
                      label={<RichText content={`${opt.key}. ${opt.text}`} />}
                      sx={{
                        mb: 0.5,
                        p: 1,
                        borderRadius: 1,
                        bgcolor: checked ? 'primary.50' : 'transparent',
                        border: '1px solid',
                        borderColor: checked ? 'primary.light' : 'transparent',
                      }}
                    />
                  )
                })}
              </FormGroup>
            </FormControl>
          </Paper>
        )}

        {isJudge && (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ color: 'text.secondary', mb: 1 }}>
                判断题
              </FormLabel>
              <RadioGroup
                value={currentAnswer ?? ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
              >
                {['true', 'false'].map(v => (
                  <FormControlLabel
                    key={v}
                    value={v}
                    control={<Radio />}
                    label={v === 'true' ? '正确' : '错误'}
                    sx={{ mb: 0.5, p: 1, borderRadius: 1, bgcolor: currentAnswer === v ? 'primary.50' : 'transparent', border: '1px solid', borderColor: currentAnswer === v ? 'primary.light' : 'transparent' }}
                  />
                ))}
              </RadioGroup>
            </FormControl>
          </Paper>
        )}

        {/* default 单选题 */}
        {!isMulti && !isJudge && !isFillBlank && !isEssay && (
          <Paper sx={{ p: 2, mb: 3 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ color: 'text.secondary', mb: 1 }}>
                单选题
              </FormLabel>
              <RadioGroup
                value={currentAnswer ?? ''}
                onChange={e => handleSelectAnswer(currentQuestion.id, e.target.value)}
              >
                {(currentQuestion.options || []).map(opt => (
                  <FormControlLabel
                    key={opt.key}
                    value={opt.key}
                    control={<Radio />}
                    label={<RichText content={`${opt.key}. ${opt.text}`} />}
                    sx={{
                      mb: 0.5, p: 1, borderRadius: 1,
                      bgcolor: currentAnswer === opt.key ? 'primary.50' : 'transparent',
                      border: '1px solid',
                      borderColor: currentAnswer === opt.key ? 'primary.light' : 'transparent',
                    }}
                  />
                ))}
              </RadioGroup>
            </FormControl>
          </Paper>
        )}

'''

if old_text != old_section:
    print("Old text check (first 80 chars):", repr(old_text[:80]))
    print("--- old section start ---")
    print(repr(old_section[:80]))
    print("MISMATCH")
else:
    print("Old section confirmed clean")

new_content = content[:idx_old_start] + new_text + content[next_nav:]
print(f"Replaced {len(old_text)} chars with {len(new_text)} chars")

with open("client/src/pages/PracticePage.tsx", "w", encoding="utf-8") as f:
    f.write(new_content)

print("Done")

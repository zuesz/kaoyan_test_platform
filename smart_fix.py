#!/usr/bin/env python3
"""Smart fix for Python files with garbled quotes."""
import re
from pathlib import Path

ROOT = Path(r"D:\rep\kaoyan_test_platform\server\app\models")

def fix_quotes(text):
    """Fix broken quotes in Python code."""
    # Fix triple quotes: """"word"""" -> """word"""
    text = re.sub(r'""""([^"]*?)""""', r'"""\1"""', text)

    # Fix double quotes used as docstrings: ""word"" -> """word"""
    # Only if it's at the start of a line (likely a docstring)
    lines = text.split('\n')
    fixed_lines = []
    for line in lines:
        # Check if line starts with "" (not """")
        stripped = line.lstrip()
        if stripped.startswith('""') and not stripped.startswith('"""') and not stripped.startswith('""""'):
            # Find the closing ""
            match = re.match(r'^(\s*)""(.*)""(.*)$', line)
            if match:
                indent, content, rest = match.groups()
                line = f'{indent}"""{content}"""{rest}'
        fixed_lines.append(line)

    text = '\n'.join(fixed_lines)

    # Fix string values with broken quotes: =""""value"""" -> ="value"
    text = re.sub(r'="""([^"]*?)""""', r'="\1"', text)

    return text

def fix_file(filepath):
    """Fix a single file."""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            original = f.read()

        fixed = fix_quotes(original)

        if fixed != original:
            with open(filepath, 'w', encoding='utf-8', newline='') as f:
                f.write(fixed)
            print(f"Fixed: {filepath.name}")
            return True
        return False
    except Exception as e:
        print(f"Error: {filepath.name} - {e}")
        return False

def main():
    """Process all model files."""
    for py_file in ROOT.glob("*.py"):
        fix_file(py_file)

if __name__ == "__main__":
    main()

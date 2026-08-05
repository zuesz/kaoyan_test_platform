#!/usr/bin/env python3
"""Fix Python files by only removing garbled non-ASCII characters."""
import os
import re
from pathlib import Path

# Root directory
ROOT = Path(r"D:\rep\kaoyan_test_platform\server")

def fix_file(filepath):
    """Fix a single Python file."""
    try:
        # Read as binary to preserve encoding
        with open(filepath, 'rb') as f:
            content = f.read()

        # Decode as UTF-8
        try:
            text = content.decode('utf-8')
        except UnicodeDecodeError:
            print(f"Skipping (encoding error): {filepath.name}")
            return False

        original = text

        # Remove BOM
        if text.startswith('\ufeff'):
            text = text[1:]

        # Only remove garbled characters that are NOT:
        # - ASCII (\x00-\x7F)
        # - Chinese (\u4e00-\u9fff)
        # - Newlines, tabs, spaces
        # Keep all valid Python syntax including quotes, f-strings, etc.

        # Pattern: remove non-ASCII non-Chinese characters
        # But be careful with string literals
        def clean_char(char):
            code = ord(char)
            # Keep ASCII, Chinese, newlines, tabs
            if code < 128 or (0x4e00 <= code <= 0x9fff) or char in '\n\r\t':
                return char
            # Remove everything else
            return ''

        text = ''.join(clean_char(c) for c in text)

        if text != original:
            # Write back as UTF-8 without BOM
            with open(filepath, 'w', encoding='utf-8', newline='') as f:
                f.write(text)
            return True
        return False
    except Exception as e:
        print(f"Error processing {filepath}: {e}")
        return False

def main():
    """Process all Python files."""
    count = 0
    for py_file in ROOT.rglob("*.py"):
        if fix_file(py_file):
            print(f"Fixed: {py_file.name}")
            count += 1

    print(f"\nTotal files fixed: {count}")

if __name__ == "__main__":
    main()

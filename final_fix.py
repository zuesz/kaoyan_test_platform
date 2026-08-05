#!/usr/bin/env python3
"""Final comprehensive fix for all Python files."""
import os
import re
from pathlib import Path
import ast

ROOT = Path(r"D:\rep\kaoyan_test_platform\server")

def is_valid_python(code):
    """Check if code is valid Python syntax."""
    try:
        ast.parse(code)
        return True
    except:
        return False

def contains_garbled(text):
    """Check if text contains garbled characters."""
    for c in text:
        code = ord(c)
        # Allow: ASCII, Chinese, newlines, tabs
        if code >= 128 and not (0x4e00 <= code <= 0x9fff):
            return True
    return False

def fix_file(filepath):
    """Fix a single Python file."""
    try:
        with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
            original = f.read()

        # Remove BOM
        text = original.lstrip('\ufeff')

        # Clean all non-ASCII non-Chinese characters
        cleaned = []
        for c in text:
            code = ord(c)
            # Keep ASCII, Chinese, newlines, tabs
            if code < 128 or (0x4e00 <= code <= 0x9fff) or c in '\n\r\t':
                cleaned.append(c)
            # Else: remove garbled character

        text = ''.join(cleaned)

        # Fix broken docstrings: ""word"" -> """word"""
        text = re.sub(r'""([^"\n]{1,200}?)""', r'"""\1"""', text)

        # Fix multiple quotes
        text = re.sub(r'""""+', '"""', text)

        # Validate syntax
        if not is_valid_python(text):
            print(f"  SKIP (syntax error): {filepath.name}")
            return False

        if text != original:
            with open(filepath, 'w', encoding='utf-8', newline='') as f:
                f.write(text)
            print(f"  FIXED: {filepath.name}")
            return True

        return False

    except Exception as e:
        print(f"  ERROR: {filepath.name} - {e}")
        return False

def main():
    """Process all Python files."""
    print("\nStarting comprehensive fix...")
    print("="*50)
    count = 0
    for py_file in sorted(ROOT.rglob("*.py")):
        if fix_file(py_file):
            count += 1

    print("="*50)
    print(f"Total files fixed: {count}\n")

if __name__ == "__main__":
    main()

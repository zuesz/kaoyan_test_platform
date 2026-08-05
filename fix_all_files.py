#!/usr/bin/env python3
"""Fix all Python files in the project by removing garbled text."""
import os
import re
from pathlib import Path

# Root directory
ROOT = Path(r"D:\rep\kaoyan_test_platform\server")

# Patterns to remove (garbled UTF-8)
GARBLED_PATTERNS = [
    # Common garbled sequences
    r'[^\x00-\x7F\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7a3]',  # Non-ASCII, Non-CJK
]

def fix_file(filepath):
    """Fix a single Python file."""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        original = content
        
        # Remove BOM
        if content.startswith('\ufeff'):
            content = content[1:]
        
        # Fix broken docstrings (double quotes without triple)
        content = re.sub(r'""([^"]*?)""', r'"""\1"""', content)
        content = re.sub(r'"\s+([^"]*?)\s*"', r'"""\1"""', content)
        
        # Remove garbled characters (keep only ASCII + Chinese)
        # Replace non-ASCII non-Chinese with empty or placeholder
        content = re.sub(r'[^\x00-\x7F\u4e00-\u9fff\n\r\t]', '', content)
        
        # Clean up extra whitespace
        content = re.sub(r'\n{3,}', '\n\n', content)
        
        if content != original:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(content)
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

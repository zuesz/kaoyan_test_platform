#!/usr/bin/env python3
"""Fix all Python files with encoding issues."""
import re
import ast
from pathlib import Path

ROOT = Path(r"D:\rep\kaoyan_test_platform\server\app")


def fix_quotes(text):
    """Fix broken quotes in Python code."""
    # Fix triple quotes: """"word"""" -> """word"""
    text = re.sub(r'""""([^"]*?)""""', r'"""\1"""', text)
    text = re.sub(r"""""""",  r'"""', text)
    text = re.sub(r"""""""", r'"""', text)

    # Fix double quotes: =""""value"""" -> ="value"
    text = re.sub(r'="""([^"]*?)""""', r'="\1"', text)
    text = re.sub(r"='''([^']*?)'''", r"='\1'", text)

    # Fix lines with broken docstrings
    lines = text.split('\n')
    fixed_lines = []
    for line in lines:
        stripped = line.lstrip()

        # Check for docstring pattern
        if stripped.startswith('""') and not stripped.startswith('"""'):
            match = re.match(r'^(\s*)""(.*)""(.*)$', line)
            if match:
                indent, content, rest = match.groups()
                line = f'{indent}"""{content}"""{rest}'

        fixed_lines.append(line)

    return '\n'.join(fixed_lines)


def fix_file(filepath):
    """Fix a single file."""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            original = f.read()

        # Try to parse first
        try:
            ast.parse(original)
            return False  # Already OK
        except SyntaxError:
            pass

        # Fix quotes
        fixed = fix_quotes(original)

        # Verify fix
        try:
            ast.parse(fixed)
            with open(filepath, 'w', encoding='utf-8', newline='') as f:
                f.write(fixed)
            print(f"Fixed: {filepath.relative_to(ROOT.parent.parent)}")
            return True
        except SyntaxError as e:
            print(f"Still broken: {filepath.relative_to(ROOT.parent.parent)} - {e}")
            return False

    except Exception as e:
        print(f"Error: {filepath.name} - {e}")
        return False


def main():
    """Process all Python files."""
    count = 0
    for py_file in ROOT.rglob("*.py"):
        if fix_file(py_file):
            count += 1

    print(f"\nFixed {count} files")


if __name__ == "__main__":
    main()

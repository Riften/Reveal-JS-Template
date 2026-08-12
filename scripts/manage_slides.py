#!/usr/bin/env python3
"""Add, delete, or move numbered Reveal.js slide files."""

from __future__ import annotations

import argparse
import re
import sys
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence


REPOSITORY_ROOT = Path(__file__).resolve().parents[1]
SLIDE_PATTERN = re.compile(r"^(\d{3})-(.+)\.html$")
DOCUMENT_PATTERN = re.compile(r"^(\d{3})-(.+)\.md$")
POSITION_PATTERN = re.compile(r"^\d{3}$")
NAME_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")


class SlideToolError(Exception):
    """An input or repository state that prevents a safe operation."""


@dataclass(frozen=True)
class Page:
    position: int
    name: str
    slide_path: Path
    document_path: Path | None = None


@dataclass(frozen=True)
class ChangeSet:
    renames: tuple[tuple[Path, Path], ...]
    deletes: tuple[Path, ...] = ()
    creates: tuple[Path, ...] = ()

    def descriptions(self, root: Path) -> list[str]:
        lines = [
            f"rename {source.relative_to(root)} -> {destination.relative_to(root)}"
            for source, destination in self.renames
        ]
        lines.extend(f"delete {path.relative_to(root)}" for path in self.deletes)
        lines.extend(f"create {path.relative_to(root)}" for path in self.creates)
        return lines


def parse_position(value: str, label: str = "position") -> int:
    if not POSITION_PATTERN.fullmatch(value):
        raise SlideToolError(f"{label} must be exactly three digits: {value!r}")
    return int(value)


def validate_name(name: str) -> None:
    if not NAME_PATTERN.fullmatch(name):
        raise SlideToolError(
            "name must start with an ASCII letter or digit and contain only "
            "letters, digits, dots, underscores, or hyphens"
        )


def scan_pages(root: Path) -> list[Page]:
    slides_dir = root / "slides"
    documents_dir = root / "doc"
    if not slides_dir.is_dir():
        raise SlideToolError(f"slides directory does not exist: {slides_dir}")
    if not documents_dir.is_dir():
        raise SlideToolError(f"doc directory does not exist: {documents_dir}")

    page_data: dict[int, tuple[str, Path]] = {}
    for path in sorted(slides_dir.glob("*.html")):
        match = SLIDE_PATTERN.fullmatch(path.name)
        if not match:
            raise SlideToolError(
                f"slide filename must use NNN-name.html format: {path.name}"
            )
        position = int(match.group(1))
        if position in page_data:
            other_path = page_data[position][1]
            raise SlideToolError(
                f"duplicate slide position {position:03d}: "
                f"{other_path.name}, {path.name}"
            )
        page_data[position] = (match.group(2), path)

    documents: dict[tuple[int, str], Path] = {}
    for path in sorted(documents_dir.glob("*.md")):
        match = DOCUMENT_PATTERN.fullmatch(path.name)
        if not match:
            continue
        key = (int(match.group(1)), match.group(2))
        expected_slide = page_data.get(key[0])
        if expected_slide is None or expected_slide[0] != key[1]:
            raise SlideToolError(
                f"numbered document has no matching slide: {path.name}"
            )
        documents[key] = path

    return [
        Page(
            position=position,
            name=name,
            slide_path=slide_path,
            document_path=documents.get((position, name)),
        )
        for position, (name, slide_path) in sorted(page_data.items())
    ]


def require_page(pages: Sequence[Page], position: int, label: str) -> Page:
    page = next((item for item in pages if item.position == position), None)
    if page is None:
        raise SlideToolError(f"no slide exists at {label} {position:03d}")
    return page


def validate_positions(position_by_page: dict[Page, int]) -> None:
    new_positions = list(position_by_page.values())
    invalid = [position for position in new_positions if not 0 <= position <= 999]
    if invalid:
        raise SlideToolError(
            "operation would exceed the three-digit position range: "
            + ", ".join(str(position) for position in sorted(invalid))
        )
    if len(set(new_positions)) != len(new_positions):
        duplicates = sorted(
            position
            for position in set(new_positions)
            if new_positions.count(position) > 1
        )
        raise SlideToolError(
            "operation would create duplicate positions: "
            + ", ".join(f"{position:03d}" for position in duplicates)
        )


def build_changes(
    root: Path,
    pages: Sequence[Page],
    *,
    mode: str,
    position: int,
    name: str | None = None,
    destination: int | None = None,
    new_part: bool = False,
    with_document: bool = False,
) -> ChangeSet:
    source_page = require_page(pages, position, "position")
    position_by_page = {page: page.position for page in pages}
    deleted_page: Page | None = None
    created_position: int | None = None

    if mode == "add":
        if name is None:
            raise SlideToolError("--name is required in add mode")
        validate_name(name)
        source_part = position // 100
        if new_part:
            created_position = (source_part + 1) * 100
            for page in pages:
                if page.position // 100 > source_part:
                    position_by_page[page] = page.position + 100
        else:
            if position % 100 == 99:
                raise SlideToolError(
                    f"cannot insert after {position:03d}: the part has no position left"
                )
            if any(
                page.position // 100 == source_part
                and page.position > position
                and page.position % 100 == 99
                for page in pages
            ):
                raise SlideToolError(
                    f"cannot insert in part {source_part}: position "
                    f"{source_part}99 would overflow"
                )
            created_position = position + 1
            for page in pages:
                if page.position // 100 == source_part and page.position > position:
                    position_by_page[page] = page.position + 1
    elif mode == "delete":
        deleted_page = source_page
        del position_by_page[source_page]
        source_part = position // 100
        for page in pages:
            if page.position // 100 == source_part and page.position > position:
                position_by_page[page] = page.position - 1
    elif mode == "move":
        if destination is None:
            raise SlideToolError("--to is required in move mode")
        target_page = require_page(pages, destination, "destination")
        if source_page == target_page:
            raise SlideToolError("a slide cannot be moved after itself")

        source_part = position // 100
        target_part = destination // 100
        if source_part == target_part:
            if position < destination:
                for page in pages:
                    if position < page.position <= destination:
                        position_by_page[page] = page.position - 1
                position_by_page[source_page] = destination
            else:
                for page in pages:
                    if destination < page.position < position:
                        position_by_page[page] = page.position + 1
                position_by_page[source_page] = destination + 1
        else:
            if destination % 100 == 99:
                raise SlideToolError(
                    f"cannot move after {destination:03d}: the part has no position left"
                )
            if any(
                page.position // 100 == target_part
                and page.position > destination
                and page.position % 100 == 99
                for page in pages
            ):
                raise SlideToolError(
                    f"cannot insert in part {target_part}: position "
                    f"{target_part}99 would overflow"
                )
            for page in pages:
                if page.position // 100 == source_part and page.position > position:
                    position_by_page[page] = page.position - 1
                if page.position // 100 == target_part and page.position > destination:
                    position_by_page[page] = page.position + 1
            position_by_page[source_page] = destination + 1
    else:
        raise SlideToolError(f"unsupported mode: {mode}")

    validate_positions(position_by_page)
    if created_position is not None:
        if not 0 <= created_position <= 999:
            raise SlideToolError(
                "operation would exceed the three-digit position range: "
                f"{created_position}"
            )
        if created_position in position_by_page.values():
            raise SlideToolError(
                f"operation would create duplicate position {created_position:03d}"
            )

    renames: list[tuple[Path, Path]] = []
    for page, new_position in position_by_page.items():
        if new_position == page.position:
            continue
        renames.append(
            (page.slide_path, root / "slides" / f"{new_position:03d}-{page.name}.html")
        )
        if page.document_path is not None:
            renames.append(
                (
                    page.document_path,
                    root / "doc" / f"{new_position:03d}-{page.name}.md",
                )
            )

    deletes: list[Path] = []
    if deleted_page is not None:
        deletes.append(deleted_page.slide_path)
        if deleted_page.document_path is not None:
            deletes.append(deleted_page.document_path)

    creates: list[Path] = []
    if created_position is not None and name is not None:
        creates.append(root / "slides" / f"{created_position:03d}-{name}.html")
        if with_document:
            creates.append(root / "doc" / f"{created_position:03d}-{name}.md")

    return ChangeSet(
        renames=tuple(sorted(renames)),
        deletes=tuple(sorted(deletes)),
        creates=tuple(sorted(creates)),
    )


def apply_changes(changes: ChangeSet) -> None:
    sources = {source for source, _ in changes.renames} | set(changes.deletes)
    destinations = {destination for _, destination in changes.renames} | set(
        changes.creates
    )
    if len(destinations) != len(changes.renames) + len(changes.creates):
        raise SlideToolError("operation would create conflicting filenames")
    blocked = sorted(path for path in destinations if path.exists() and path not in sources)
    if blocked:
        raise SlideToolError(
            "destination already exists: " + ", ".join(str(path) for path in blocked)
        )

    staged: dict[Path, Path] = {}
    completed_destinations: dict[Path, Path] = {}
    created: list[Path] = []
    try:
        for source in sorted(sources):
            temporary = source.with_name(f".{source.name}.slide-tool-{uuid.uuid4().hex}")
            source.rename(temporary)
            staged[source] = temporary
        for source, destination in changes.renames:
            staged[source].rename(destination)
            completed_destinations[destination] = source
        for path in changes.creates:
            path.touch(exist_ok=False)
            created.append(path)
    except OSError as error:
        for path in reversed(created):
            path.unlink(missing_ok=True)
        for destination, source in completed_destinations.items():
            if destination.exists():
                destination.rename(staged[source])
        for source, temporary in staged.items():
            if temporary.exists():
                temporary.rename(source)
        raise SlideToolError(f"unable to apply file changes: {error}") from error

    for source in changes.deletes:
        staged[source].unlink()


def create_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", required=True, choices=("add", "delete", "move"))
    parser.add_argument(
        "--pos",
        required=True,
        help="three-digit source position; add inserts below this slide",
    )
    parser.add_argument("--name", help="new slide filename stem (add mode only)")
    parser.add_argument("--to", help="three-digit destination to move below")
    parser.add_argument(
        "--new-part",
        action="store_true",
        help="add a new part immediately after the part containing --pos",
    )
    parser.add_argument(
        "--with-doc",
        action="store_true",
        help="create an empty matching Markdown document in add mode",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="print the planned changes without modifying files",
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=REPOSITORY_ROOT,
        help=argparse.SUPPRESS,
    )
    return parser


def validate_mode_arguments(args: argparse.Namespace) -> int | None:
    if args.mode == "add":
        if args.name is None:
            raise SlideToolError("--name is required in add mode")
        if args.to is not None:
            raise SlideToolError("--to is only valid in move mode")
    else:
        if args.name is not None:
            raise SlideToolError("--name is only valid in add mode")
        if args.new_part:
            raise SlideToolError("--new-part is only valid in add mode")
        if args.with_doc:
            raise SlideToolError("--with-doc is only valid in add mode")

    if args.mode == "move":
        if args.to is None:
            raise SlideToolError("--to is required in move mode")
        return parse_position(args.to, "destination")
    if args.to is not None:
        raise SlideToolError("--to is only valid in move mode")
    return None


def main(argv: Sequence[str] | None = None) -> int:
    parser = create_parser()
    args = parser.parse_args(argv)
    try:
        position = parse_position(args.pos)
        destination = validate_mode_arguments(args)
        root = args.root.resolve()
        pages = scan_pages(root)
        changes = build_changes(
            root,
            pages,
            mode=args.mode,
            position=position,
            name=args.name,
            destination=destination,
            new_part=args.new_part,
            with_document=args.with_doc,
        )
        descriptions = changes.descriptions(root)
        if not descriptions:
            print("No file changes are needed.")
            return 0
        prefix = "Would " if args.dry_run else ""
        for description in descriptions:
            print(prefix + description)
        if not args.dry_run:
            apply_changes(changes)
    except SlideToolError as error:
        parser.error(str(error))
    return 0


if __name__ == "__main__":
    sys.exit(main())

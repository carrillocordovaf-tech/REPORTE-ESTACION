"""Genera los iconos PNG de la PWA sin dependencias externas.

Uso: python scripts/generate-icons.py
Dibuja un semáforo estilizado sobre fondo azul oscuro (color de la app).
"""

from pathlib import Path
import struct
import zlib

BACKGROUND = (11, 31, 51, 255)
COLORS = [(22, 163, 74, 255), (250, 204, 21, 255), (239, 68, 68, 255)]


def build_png(size: int) -> bytes:
    rows = []
    center_x = size / 2
    radius = size * 0.115
    gap = size * 0.28
    centers_y = [size / 2 - gap, size / 2, size / 2 + gap]

    for y in range(size):
        row = bytearray([0])  # filtro PNG "none"
        for x in range(size):
            pixel = BACKGROUND
            for index, cy in enumerate(centers_y):
                distance = ((x - center_x) ** 2 + (y - cy) ** 2) ** 0.5
                if distance <= radius:
                    pixel = COLORS[index]
                    break
            row.extend(pixel)
        rows.append(bytes(row))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    header = struct.pack(">2I5B", size, size, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
        + chunk(b"IEND", b"")
    )


def main() -> None:
    output = Path(__file__).resolve().parents[1] / "public" / "icons"
    output.mkdir(parents=True, exist_ok=True)
    for size in (192, 512):
        (output / f"icon-{size}.png").write_bytes(build_png(size))
        print(f"Generado: {output / f'icon-{size}.png'}")


if __name__ == "__main__":
    main()

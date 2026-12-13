"""ttf.py — parser TrueType minimal untuk membuat glyph DefineFont3.

Tidak memakai fontTools: hanya tabel yang dibutuhkan SWF.

    head   : unitsPerEm, indexToLocFormat
    maxp   : numGlyphs
    hhea   : numberOfHMetrics, ascent/descent/leading
    hmtx   : advance width per glyph
    cmap   : format 4 & 12 -> codepoint ke glyph id
    loca   : offset glyf
    glyf   : kontur kuadratik (simple + composite)

Kontur dikembalikan dalam satuan font (y ke atas). Pemanggil yang membalik y
dan menskalakan ke twips.
"""
from __future__ import annotations

import struct


class TTFError(Exception):
    pass


class TTF:
    def __init__(self, data: bytes) -> None:
        self.data = data
        if data[:4] not in (b"\x00\x01\x00\x00", b"true", b"OTTO", b"ttcf"):
            raise TTFError(f"bukan sfnt: {data[:4]!r}")
        num = struct.unpack(">H", data[4:6])[0]
        self.tables: dict[str, tuple[int, int]] = {}
        for i in range(num):
            off = 12 + i * 16
            tag = data[off:off + 4].decode("latin-1")
            start, length = struct.unpack(">II", data[off + 8:off + 16])
            self.tables[tag] = (start, length)

        head = self.table("head")
        self.units_per_em = struct.unpack(">H", head[18:20])[0] or 1000
        self.index_to_loc = struct.unpack(">h", head[50:52])[0]

        maxp = self.table("maxp")
        self.num_glyphs = struct.unpack(">H", maxp[4:6])[0]

        hhea = self.table("hhea")
        self.ascent = struct.unpack(">h", hhea[4:6])[0]
        self.descent = struct.unpack(">h", hhea[6:8])[0]
        self.leading = struct.unpack(">h", hhea[8:10])[0]
        self.num_hmetrics = struct.unpack(">H", hhea[34:36])[0]

        self.advances = self._read_hmtx()
        self.cmap = self._read_cmap()

    def table(self, tag: str) -> bytes:
        if tag not in self.tables:
            raise TTFError(f"tabel {tag} tidak ada")
        start, length = self.tables[tag]
        return self.data[start:start + length]

    # ---------------------------------------------------------------- hmtx
    def _read_hmtx(self) -> list[int]:
        hmtx = self.table("hmtx")
        out = []
        last = 0
        for i in range(self.num_glyphs):
            if i < self.num_hmetrics:
                last = struct.unpack(">H", hmtx[i * 4:i * 4 + 2])[0]
            out.append(last)
        return out

    # ---------------------------------------------------------------- cmap
    def _read_cmap(self) -> dict[int, int]:
        cmap = self.table("cmap")
        n = struct.unpack(">H", cmap[2:4])[0]
        best = None
        for i in range(n):
            off = 4 + i * 8
            pid, eid, sub = struct.unpack(">HHI", cmap[off:off + 8])
            if (pid, eid) in ((3, 1), (3, 10), (0, 3), (0, 4)):
                best = sub
        if best is None:
            pos = 4
            best = struct.unpack(">I", cmap[pos + 4:pos + 8])[0]
        return self._parse_cmap_sub(cmap[best:])

    def _parse_cmap_sub(self, sub: bytes) -> dict[int, int]:
        fmt = struct.unpack(">H", sub[0:2])[0]
        out: dict[int, int] = {}
        if fmt == 4:
            segx2 = struct.unpack(">H", sub[6:8])[0]
            segs = segx2 // 2
            end_p = 14
            start_p = end_p + segx2 + 2
            delta_p = start_p + segx2
            range_p = delta_p + segx2
            for s in range(segs):
                end = struct.unpack(">H", sub[end_p + s * 2:end_p + s * 2 + 2])[0]
                start = struct.unpack(">H", sub[start_p + s * 2:start_p + s * 2 + 2])[0]
                delta = struct.unpack(">h", sub[delta_p + s * 2:delta_p + s * 2 + 2])[0]
                ro = struct.unpack(">H", sub[range_p + s * 2:range_p + s * 2 + 2])[0]
                for c in range(start, end + 1):
                    if c == 0xFFFF:
                        continue
                    if ro == 0:
                        gid = (c + delta) & 0xFFFF
                    else:
                        gp = range_p + s * 2 + ro + (c - start) * 2
                        if gp + 2 > len(sub):
                            continue
                        gid = struct.unpack(">H", sub[gp:gp + 2])[0]
                        if gid:
                            gid = (gid + delta) & 0xFFFF
                    if gid:
                        out[c] = gid
        elif fmt == 12:
            ngroups = struct.unpack(">I", sub[12:16])[0]
            for g in range(ngroups):
                p = 16 + g * 12
                sc, ec, sg = struct.unpack(">III", sub[p:p + 12])
                for k, c in enumerate(range(sc, ec + 1)):
                    out[c] = sg + k
        return out

    # ---------------------------------------------------------------- glyf
    def _loca(self) -> list[int]:
        loca = self.table("loca")
        if self.index_to_loc == 0:
            return [struct.unpack(">H", loca[i * 2:i * 2 + 2])[0] * 2
                    for i in range(self.num_glyphs + 1)]
        return [struct.unpack(">I", loca[i * 4:i * 4 + 4])[0]
                for i in range(self.num_glyphs + 1)]

    def glyph_contours(self, gid: int, depth: int = 0) -> list[list[tuple[float, float, int]]]:
        """Kontur glyph: [[(x, y, on_curve), ...], ...] dalam satuan font."""
        if gid < 0 or gid >= self.num_glyphs or depth > 6:
            return []
        loca = self._loca()
        start, end = loca[gid], loca[gid + 1]
        if start == end:
            return []
        glyf = self.table("glyf")
        g = glyf[start:end]
        if len(g) < 10:
            return []
        nc = struct.unpack(">h", g[0:2])[0]
        if nc >= 0:
            return self._simple(g, nc)
        return self._composite(g, depth)

    def _simple(self, g: bytes, nc: int) -> list[list[tuple[float, float, int]]]:
        p = 10
        end_pts = [struct.unpack(">H", g[p + i * 2:p + i * 2 + 2])[0] for i in range(nc)]
        p += nc * 2
        npts = end_pts[-1] + 1 if end_pts else 0
        ilen = struct.unpack(">H", g[p:p + 2])[0]
        p += 2 + ilen
        flags = []
        while len(flags) < npts:
            f = g[p]
            p += 1
            flags.append(f)
            if f & 8:
                rep = g[p]
                p += 1
                flags.extend([f] * rep)
        flags = flags[:npts]
        xs = []
        v = 0
        for f in flags:
            if f & 2:
                d = g[p]
                p += 1
                v += d if f & 16 else -d
            elif not f & 16:
                v += struct.unpack(">h", g[p:p + 2])[0]
                p += 2
            xs.append(v)
        ys = []
        v = 0
        for f in flags:
            if f & 4:
                d = g[p]
                p += 1
                v += d if f & 32 else -d
            elif not f & 32:
                v += struct.unpack(">h", g[p:p + 2])[0]
                p += 2
            ys.append(v)
        out = []
        s = 0
        for e in end_pts:
            out.append([(float(xs[i]), float(ys[i]), 1 if flags[i] & 1 else 0)
                        for i in range(s, e + 1)])
            s = e + 1
        return out

    def _composite(self, g: bytes, depth: int) -> list[list[tuple[float, float, int]]]:
        p = 10
        out: list[list[tuple[float, float, int]]] = []
        while True:
            flags, gid = struct.unpack(">HH", g[p:p + 4])
            p += 4
            if flags & 0x0001:
                a1, a2 = struct.unpack(">hh", g[p:p + 4])
                p += 4
            else:
                a1, a2 = struct.unpack(">bb", g[p:p + 2])
                p += 2
            dx = dy = 0.0
            if flags & 0x0002:
                dx, dy = float(a1), float(a2)
            a = d = 1.0
            b = c = 0.0
            if flags & 0x0008:
                a = d = struct.unpack(">h", g[p:p + 2])[0] / 16384.0
                p += 2
            elif flags & 0x0040:
                a, d = (struct.unpack(">h", g[p:p + 2])[0] / 16384.0,
                        struct.unpack(">h", g[p + 2:p + 4])[0] / 16384.0)
                p += 4
            elif flags & 0x0080:
                a, b, c, d = (struct.unpack(">h", g[p + i * 2:p + i * 2 + 2])[0] / 16384.0
                              for i in range(4))
                p += 8
            for cont in self.glyph_contours(gid, depth + 1):
                out.append([(a * x + c * y + dx, b * x + d * y + dy, on)
                            for (x, y, on) in cont])
            if not flags & 0x0020:
                break
        return out


def load(path: str) -> TTF:
    with open(path, "rb") as fh:
        return TTF(fh.read())

import java.io.File;

import tv.porst.swfretools.parser.SWFBinaryParser;
import tv.porst.swfretools.parser.structures.RectParser;
import static tv.porst.swfretools.parser.SWFParserHelpers.*;

/** Debug probe: replays DefineFont3 parsing and reports byte positions. */
public final class FontProbe {
  public static void main(final String[] args) throws Exception {
    final byte[] data = java.nio.file.Files.readAllBytes(new File(args[0]).toPath());
    final SWFBinaryParser p = new SWFBinaryParser(data);
    p.readUInt8();
    p.readUInt8();
    p.readUInt8();
    final int version = p.readUInt8().value();
    final long len = p.readUInt32().value();
    RectParser.parse(p, "FrameSize");
    p.readUInt16();
    p.readUInt16();
    System.out.printf("hdr end=%d version=%d len=%d%n", p.getBytePosition(), version, len);

    final int code = p.readUInt16().value();
    final int tagCode = code >> 6;
    int bodyLen = code & 0x3F;
    if (bodyLen == 0x3F) {
      bodyLen = p.readUInt32().value().intValue();
    }
    final int end = p.getBytePosition() + bodyLen;
    System.out.printf("tag %d len=%d bodyStart=%d end=%d%n",
        tagCode, bodyLen, p.getBytePosition(), end);

    parseUINT16(p, 6, "FontId");
    p.readFlag();
    for (int i = 0; i < 7; i++) {
      p.readFlag();
    }
    parseUINT8(p, 6, "Lang");
    final int nameLen = parseUINT8(p, 6, "NameLen").value();
    parseString(p, nameLen, 6, "Name");
    final int numGlyphs = parseUINT16(p, 6, "NumGlyphs").value();
    System.out.printf("after head: %d numGlyphs=%d%n", p.getBytePosition(), numGlyphs);

    final long[] offs = new long[numGlyphs];
    for (int i = 0; i < numGlyphs; i++) {
      offs[i] = parseUINT32(p, 6, "off" + i).value();
    }
    final long cto = parseUINT32(p, 6, "CodeTableOffset").value();
    System.out.printf("after offsets: %d off0=%d offN=%d cto=%d%n",
        p.getBytePosition(), offs[0], offs[numGlyphs - 1], cto);

    for (int i = 0; i < numGlyphs; i++) {
      final int before = p.getBytePosition();
      final tv.porst.splib.binaryparser.UBits nf = parseUBits(p, 4, 6, "nf");
      final tv.porst.splib.binaryparser.UBits nl = parseUBits(p, 4, 6, "nl");
      tv.porst.swfretools.parser.structures.Shape3Record r0 = null;
      do {
        final int pos = p.getBytePosition();
        final long f6 = p.peekBits(6).value().longValue();
        r0 = tv.porst.swfretools.parser.structures.ShapeRecord3Parser.parse(p, nf, nl, "rec");
        System.out.printf("  rec pos=%d first6=%02x %s end=%d%n", pos, f6,
            r0.getClass().getSimpleName(), p.getBytePosition());
      } while (!(r0 instanceof tv.porst.swfretools.parser.structures.EndShapeRecord));
      p.align();
      System.out.printf("glyph %d: start=%d end=%d bytes=%d%n",
          i, before, p.getBytePosition(), p.getBytePosition() - before);
    }
    for (int i = 0; i < numGlyphs; i++) {
      parseUINT16(p, 6, "code" + i);
    }
    System.out.printf("after codes: %d%n", p.getBytePosition());
    parseINT16(p, 6, "ascent");
    parseINT16(p, 6, "descent");
    parseINT16(p, 6, "leading");
    for (int i = 0; i < numGlyphs; i++) {
      parseINT16(p, 6, "adv" + i);
    }
    for (int i = 0; i < numGlyphs; i++) {
      RectParser.parse(p, "bounds" + i);
    }
    final int kc = parseUINT16(p, 6, "kerningCount").value();
    System.out.printf("after bounds: %d kerningCount=%d end=%d leftover=%d%n",
        p.getBytePosition(), kc, end, end - p.getBytePosition());
  }
}

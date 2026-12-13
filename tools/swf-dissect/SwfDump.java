import java.io.File;
import java.util.ArrayList;
import java.util.List;

import tv.porst.swfretools.parser.SWFParser;
import tv.porst.swfretools.parser.structures.Rect;
import tv.porst.swfretools.parser.structures.SWFFile;
import tv.porst.swfretools.parser.structures.TagList;
import tv.porst.swfretools.parser.tags.DefineSpriteTag;
import tv.porst.swfretools.parser.tags.Tag;
import tv.porst.swfretools.utils.TagNames;

/** Minimal CLI dumper on top of SWFREtools' SWF parser. */
public final class SwfDump {

  private static int num(final Object o) {
    return ((Number) o).intValue();
  }

  public static void main(final String[] args) throws Exception {
    boolean json = false;
    String path = null;
    for (final String a : args) {
      if (a.equals("--json")) {
        json = true;
      } else {
        path = a;
      }
    }
    if (path == null) {
      System.err.println("usage: SwfDump [--json] <file.swf>");
      System.exit(2);
    }
    // The SWFREtools parser prints diagnostics ("No: Wanted X but was Y")
    // straight to System.out while parsing. Capture that so stdout stays
    // machine-readable, then replay it on stderr.
    final java.io.PrintStream realOut = System.out;
    final java.io.ByteArrayOutputStream notes = new java.io.ByteArrayOutputStream();
    final SWFFile f;
    try {
      System.setOut(new java.io.PrintStream(notes, true, "UTF-8"));
      f = SWFParser.parse(new File(path));
    } finally {
      System.setOut(realOut);
    }
    for (final String note : notes.toString("UTF-8").split("\\R")) {
      if (!note.trim().isEmpty()) {
        System.err.println("[parser] " + note.trim());
      }
    }
    final Rect r = f.getFrameSize();
    final int xmin = num(r.getxMin().value());
    final int xmax = num(r.getxMax().value());
    final int ymin = num(r.getyMin().value());
    final int ymax = num(r.getyMax().value());
    final double fps = num(f.getFrameRate().value()) / 256.0;
    final int frames = num(f.getFrameCount().value());

    if (json) {
      System.out.println("{");
      System.out.printf("  \"file\": %s,%n", quote(path));
      System.out.printf("  \"compressed\": %s,%n", f.getWasCompressed());
      System.out.printf("  \"version\": %d,%n", num(f.getVersion().value()));
      System.out.printf("  \"length\": %d,%n", num(f.getFileLength().value()));
      System.out.printf(
          "  \"frameSize\": {\"xMin\": %d, \"xMax\": %d, \"yMin\": %d, \"yMax\": %d, \"widthPx\": %.1f, \"heightPx\": %.1f},%n",
          xmin, xmax, ymin, ymax, (xmax - xmin) / 20.0, (ymax - ymin) / 20.0);
      System.out.printf("  \"fps\": %.2f,%n", fps);
      System.out.printf("  \"frames\": %d,%n", frames);
      System.out.println("  \"tags\": [");
      final List<String> out = new ArrayList<String>();
      collect(f.getTags(), 1, out);
      System.out.println(String.join(",\n", out));
      System.out.println("  ]");
      System.out.println("}");
    } else {
      System.out.printf(
          "%s  version=%d  compressed=%s  length=%d  size=%.1fx%.1fpx  fps=%.2f  frames=%d%n",
          path, num(f.getVersion().value()), f.getWasCompressed(),
          num(f.getFileLength().value()),
          (xmax - xmin) / 20.0, (ymax - ymin) / 20.0, fps, frames);
      print(f.getTags(), 0);
    }
  }

  private static String quote(final String s) {
    return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
  }

  private static void collect(final TagList tags, final int depth, final List<String> out) {
    for (final Tag t : tags) {
      final int code = t.getHeader().getTagCode();
      final int off = t.getBitPosition() / 8;
      final int len = t.getHeader().getNormalizedLength();
      final String pad = "    ".repeat(depth);
      final StringBuilder sb = new StringBuilder();
      sb.append(pad)
          .append(String.format(
              "{\"code\": %d, \"name\": %s, \"offset\": %d, \"len\": %d, \"class\": %s",
              code, quote(TagNames.getPrintableTagName(code)), off, len,
              quote(t.getClass().getSimpleName())));
      if (t instanceof DefineSpriteTag) {
        final DefineSpriteTag s = (DefineSpriteTag) t;
        sb.append(String.format(", \"spriteId\": %d, \"spriteFrames\": %d",
            num(s.getSpriteId().value()), num(s.getFrameCount().value())));
        final List<String> kids = new ArrayList<String>();
        collect(s.getControlTags(), depth + 1, kids);
        sb.append(", \"children\": [\n").append(String.join(",\n", kids))
            .append("\n").append(pad).append("]");
      }
      sb.append("}");
      out.add(sb.toString());
    }
  }

  private static void print(final TagList tags, final int depth) {
    for (final Tag t : tags) {
      final int code = t.getHeader().getTagCode();
      final String indent = "  ".repeat(depth);
      System.out.printf("%s@%-6d %-22s len=%-5d %s%n", indent,
          t.getBitPosition() / 8, TagNames.getPrintableTagName(code),
          t.getHeader().getNormalizedLength(), t.getClass().getSimpleName());
      if (t instanceof DefineSpriteTag) {
        final DefineSpriteTag s = (DefineSpriteTag) t;
        System.out.printf("%s  sprite %d, %d frame%n", indent,
            num(s.getSpriteId().value()), num(s.getFrameCount().value()));
        print(s.getControlTags(), depth + 1);
      }
    }
  }
}

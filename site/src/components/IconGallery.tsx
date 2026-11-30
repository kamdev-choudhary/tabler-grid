import * as icons from "tablergrid/icons";

const glyphs = Object.entries(icons).filter(
  (entry): entry is [string, icons.IconComponent] => entry[0].startsWith("Icon") && typeof entry[1] === "function",
);

/** Every icon in tablergrid/icons, rendered at build time. */
export default function IconGallery() {
  return (
    <ul className="not-prose grid grid-cols-2 gap-2 sm:grid-cols-3">
      {glyphs.map(([name, Glyph]) => (
        <li key={name} className="flex items-center gap-3 rounded-md border border-rule px-3 py-2">
          <Glyph size={20} />
          <code className="truncate font-mono text-xs">{name}</code>
        </li>
      ))}
    </ul>
  );
}

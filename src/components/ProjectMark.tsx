const marks: Record<string, [string, string, string]> = {
  "proboy-md": [
    "#ff591b",
    "MD",
    "M8 40V20Q8 13 16 13H48Q56 13 56 21V39Q56 47 48 47H29L16 56V47Q8 47 8 40ZM32 13V6M23 27V33M41 27V33",
  ],
  "proboy-encrypt-decrypt": [
    "#6042db",
    "Vault",
    "M32 5L54 14V29Q54 47 32 59Q10 47 10 29V14ZM32 28V39M28 27A4 4 0 1 0 36 27A4 4 0 1 0 28 27",
  ],
  "proboy-js-obfuscator": [
    "#af6200",
    "JS",
    "M18 17L4 32L18 47M46 17L60 32L46 47M39 8L25 56",
  ],
  "proboy-sim-database": [
    "#008572",
    "SIM",
    "M15 6H38L51 19V57H15ZM24 28H42V46H24ZM33 28V46M24 37H42",
  ],
};
export default function ProjectMark({
  project,
}: {
  project: { slug: string; title: string };
}) {
  const [color, label, path] = marks[project.slug] ?? [
    "#ff591b",
    project.title.slice(0, 3),
    "M32 5L58 20V44L32 59L6 44V20ZM6 20L32 35L58 20M32 35V59",
  ];
  return (
    <span
      className="project-mark"
      role="img"
      aria-label={`${project.title} logo`}
      style={{ color }}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d={path} />
      </svg>
      <strong>
        ProBoy<span>{label}</span>
      </strong>
    </span>
  );
}

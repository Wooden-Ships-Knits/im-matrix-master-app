/**
 * A mini-screen of each Matrix sheet, for the front door.
 *
 * Four cards that differ only by an icon make you read four names. The
 * sheets do not look remotely alike — rows of cards, columns of colour
 * photos, a money table — so the shape of the page names it faster than
 * the word does, and the word is right there underneath anyway.
 *
 * Drawn, not photographed and not rendered from data. The front door has
 * to open instantly, and a real preview would mean fetching a season's
 * rows before anything could be painted — on a season nobody has filled
 * in yet it would also show four near-empty boxes, which reads as broken
 * rather than as empty.
 *
 * The trade is that this is a drawing of the layout rather than the
 * layout: redesign a sheet and its miniature has to be told. That is what
 * keeps them schematic — blocks and rules, nothing that pretends to be
 * content, so only a change to the SHAPE of a sheet can make one wrong.
 *
 * Colour comes from `currentColor` at various strengths, so the four of
 * them follow the season like everything else. The one exception is the
 * Master sheet's red rule, which is red because the rule is red.
 */

const FRAME = { x: 0, y: 0, width: 180, height: 112 };

// The two availability sheets are the same sheet asked of two channels,
// so they are the same picture. They are told apart by their label and by
// the weight of the ink — making them look like different sheets would be
// the lie, not the likeness.
const grid = (ink) => {
  const cells = [];
  for (let col = 0; col < 5; col += 1) {
    for (let row = 0; row < 3; row += 1) {
      cells.push(
        <rect key={`${col}-${row}`} x={11 + col * 32} y={13 + row * 31}
          width={26} height={24} rx={4}
          fill="currentColor" opacity={ink} />);
    }
  }
  return cells;
};

// One Matrix card: the photo, the two rules that divide the colourways,
// and the lines of colour names between them. At this size the rules are
// the whole point — they are what the sheet is for.
const masterCard = (x) => (
  <g key={x}>
    <rect x={x} y={11} width={50} height={90} rx={5}
      fill="currentColor" opacity={0.06} />
    <rect x={x + 5} y={16} width={40} height={26} rx={3}
      fill="currentColor" opacity={0.28} />
    <rect x={x + 5} y={47} width={34} height={3} rx={1.5}
      fill="currentColor" opacity={0.18} />
    {/* the black rule */}
    <rect x={x + 5} y={55} width={40} height={2.5} rx={1.25}
      fill="currentColor" opacity={0.8} />
    <rect x={x + 5} y={62} width={30} height={3} rx={1.5}
      fill="currentColor" opacity={0.18} />
    <rect x={x + 5} y={69} width={36} height={3} rx={1.5}
      fill="currentColor" opacity={0.18} />
    {/* and the red one */}
    <rect x={x + 5} y={77} width={40} height={2.5} rx={1.25}
      fill="var(--danger)" />
    <rect x={x + 5} y={84} width={26} height={3} rx={1.5}
      fill="currentColor" opacity={0.18} />
  </g>
);

const SHEET_ART = {
  master: [10, 65, 120].map(masterCard),

  syav: grid(0.3),

  '000av': grid(0.18),

  // Sales Historical: a style down the left and two channels across, the
  // cells that beat their threshold filled in. The numbers are the whole
  // sheet, so the miniature is nothing but a table of them.
  sales: (
    <>
      <rect x={11} y={13} width={48} height={7} rx={2}
        fill="currentColor" opacity={0.1} />
      <rect x={66} y={13} width={46} height={7} rx={2}
        fill="currentColor" opacity={0.22} />
      <rect x={119} y={13} width={46} height={7} rx={2}
        fill="currentColor" opacity={0.22} />
      {[0, 1, 2, 3, 4].map((row) => (
        <g key={row}>
          <rect x={11} y={27 + row * 15} width={48} height={9} rx={2.5}
            fill="currentColor" opacity={0.12} />
          <rect x={66} y={27 + row * 15} width={46} height={9} rx={2.5}
            fill="currentColor" opacity={row === 1 ? 0.42 : 0.16} />
          <rect x={119} y={27 + row * 15} width={46} height={9} rx={2.5}
            fill="currentColor" opacity={row === 3 ? 0.42 : 0.16} />
        </g>
      ))}
    </>
  ),

  // Shoot: the same frames as the AV sheets, mostly still empty — which
  // is what the sheet is about. Two taken, four to go.
  shoot: (
    <>
      {[0, 1].map((row) => [0, 1, 2].map((col) => {
        const taken = row * 3 + col < 2;
        return (
          <rect key={`${row}-${col}`} x={13 + col * 54} y={16 + row * 42}
            width={46} height={34} rx={5}
            fill="currentColor" opacity={taken ? 0.3 : 0.07}
            stroke="currentColor" strokeOpacity={taken ? 0 : 0.3}
            strokeDasharray={taken ? undefined : '3 3'} />
        );
      }))}
    </>
  ),

  // Placement: two rows of pictures, a name under each and nothing else,
  // the way the line sheet is laid out.
  rep: (
    <>
      {[0, 1].map((row) => [0, 1, 2, 3].map((col) => (
        <g key={`${row}-${col}`}>
          <rect x={14 + col * 39} y={9 + row * 50} width={33} height={32} rx={4}
            fill="currentColor" opacity={0.26} />
          <rect x={18 + col * 39} y={45 + row * 50} width={25} height={5} rx={2}
            fill="currentColor" opacity={0.14} />
        </g>
      )))}
    </>
  ),

  // Line Sheet: Placement's two rows, with the price and the swatches it
  // has and Placement does not.
  linesheet: (
    <>
      {[0, 1].map((row) => [0, 1, 2, 3].map((col) => (
        <g key={`${row}-${col}`}>
          <rect x={14 + col * 39} y={8 + row * 50} width={33} height={26} rx={4}
            fill="currentColor" opacity={0.26} />
          <rect x={14 + col * 39} y={38 + row * 50} width={20} height={4} rx={2}
            fill="currentColor" opacity={0.3} />
          {[0, 1, 2].map((dot) => (
            <circle key={dot} cx={17 + col * 39 + dot * 9} cy={49 + row * 50} r={3}
              fill="currentColor" opacity={0.14 + dot * 0.1} />
          ))}
        </g>
      )))}
    </>
  ),

  // Summary: this season beside the same one a year and two years before.
  // Bars, though the panel is a table: Historical is already the table.
  summary: (
    <>
      {[[48, 40, 58], [30, 44, 66], [56, 50, 78]].map((tall, group) => tall.map((h, i) => (
        <rect key={`${group}-${i}`} x={16 + group * 52 + i * 15} y={98 - h} width={12} height={h}
          rx={2.5} fill="currentColor" opacity={[0.12, 0.2, 0.36][i]} />
      )))}
    </>
  ),

  // The playground: loose cards at loose angles. Nothing lines up, which
  // is the whole of what it is — the one board on this row that is not a
  // sheet and has no order to be right or wrong about.
  playground: (
    <>
      {[[18, 20, -7], [74, 14, 4], [124, 26, -3],
        [30, 60, 5], [88, 56, -5]].map(([x, y, turn]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={38} height={30} rx={4}
            fill="currentColor" opacity={0.22}
            transform={`rotate(${turn} ${x + 19} ${y + 15})`} />
        ))}
    </>
  ),

  pricing: (
    <>
      <rect x={11} y={13} width={52} height={86} rx={5}
        fill="currentColor" opacity={0.28} />
      {[0, 1, 2, 3, 4].map((row) => (
        <g key={row}>
          <rect x={72} y={15 + row * 17} width={38} height={9} rx={2.5}
            fill="currentColor" opacity={0.12} />
          <rect x={116} y={15 + row * 17} width={52} height={9} rx={2.5}
            fill="currentColor" opacity={row === 0 ? 0.34 : 0.2} />
        </g>
      ))}
    </>
  ),
};

/** `sheet` is the id the Matrix page answers to; master is ''. */
export default function SheetThumb({ sheet }) {
  const art = SHEET_ART[sheet || 'master'];
  if (!art) return null;
  return (
    <svg className="home-thumb" viewBox="0 0 180 112" aria-hidden="true"
      preserveAspectRatio="xMidYMid meet">
      <rect {...FRAME} rx={8} fill="#fff" />
      {art}
    </svg>
  );
}

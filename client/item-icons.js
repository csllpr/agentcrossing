import { lifeItems } from '../content/living.js';

// Town notebook illustrations. Each drawing uses a 32-unit square so the
// pocket view, authoring catalog and receipts can share a crisp PNG at any DPI.
const images = new Map();
const ink = '#4e5344',
  iron = '#a0afa6',
  oak = '#bc8757',
  cream = '#fff0ba',
  sea = '#72a99b',
  blue = '#607faa',
  gold = '#edbb61',
  blush = '#db9277',
  leaf = '#8ab46c';
function illustrate(id, g) {
  g.scale(2.25, 2.25);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  function shape(d, fill, stroke = ink, width = 1.1) {
    const p = new Path2D(d);
    if (fill) {
      g.fillStyle = fill;
      g.fill(p);
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke(p);
    }
  }
  const line = (d, color, width = 1.25) => shape(d, null, color, width);
  function oval(x, y, rx, ry, color, rotation = 0, outline = false) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    if (outline) {
      g.lineWidth = 1;
      g.strokeStyle = ink;
      g.stroke();
    }
  }
  function shaft(d) {
    line(d, ink, 4.2);
    line(d, oak, 2.6);
  }
  function leaves(x, y) {
    shape('M' + x + ' ' + y + 'q-8 1-9-7 7-1 9 7z', leaf);
    shape('M' + x + ' ' + y + 'q1-8 9-8-1 7-9 8z', '#73a66a');
  }
  function daisy(col) {
    line('M13 29Q18 21 15 14', '#668b59', 2);
    shape('M15 25q-8-1-9-6 6-1 9 6Z', leaf);
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      oval(16 + Math.sin(a) * 6.1, 12 + Math.cos(a) * 6.1, 3.3, 4.4, col, -a, true);
    }
    oval(16, 12, 3.7, 3.6, gold, 0, true);
    oval(15.1, 10.8, 1.2, 1, '#fff0a7');
  }
  oval(16, 28, 10.5, 1.75, 'rgba(87,79,47,.15)');
  switch (id) {
    case 'watering-can':
      shape('M10 13Q0 6 4 18l6 4 1-3q-8-3-6-7 2-2 5 3z', sea);
      shape('M19 18l8-8 2 3-7 11-3-1z', sea);
      shape('M24 9l3-2 4 5-3 2z', gold);
      shape('M8 11q7-4 13 0l1 13q-6 5-15 0z', sea);
      oval(14.5, 11, 6.4, 2.3, '#497a71', 0, true);
      line('M10 15l-.4 7', '#b9d6af');
      break;
    case 'axe':
      shaft('M7 28l13-20');
      shape('M16 9l5-6q2 5 9 6l-6 7q-4-4-8-7z', iron);
      line('M24 13l3-4', cream);
      break;
    case 'shovel':
      shaft('M10 23L23 6');
      shape('M20 5q4-5 8-.2l-2 4q-4 2-6-4z', oak);
      shape('M7 17l8 6q-4 8-12 6 0-8 4-12z', iron);
      line('M10 22l-4 4', '#d4dcd0');
      break;
    case 'pole':
      shaft('M5 28L27 4');
      for (const [x, y] of [
        [8, 25],
        [15, 17],
        [22, 10],
      ])
        line('M' + (x - 1) + ' ' + (y - 2) + 'l3 3', '#748551', 1.7);
      break;
    case 'ladder':
      for (const [x, y] of [
        [8, 22],
        [11, 16],
        [14, 10],
      ])
        shaft('M' + x + ' ' + y + 'l10 4');
      shaft('M5 27L16 3');
      shaft('M15 30L26 7');
      break;
    case 'rod':
      line('M5 28Q15 7 25 4', ink, 2.5);
      line('M5 28l7-10', oak, 3);
      line('M25 4Q29 15 24 21', '#9d9c73', 1);
      oval(23.8, 22.5, 2, 3.2, blush, 0.22, true);
      oval(10.5, 22, 2.3, 2.4, gold, 0, true);
      break;
    case 'net':
      shaft('M6 28l11-14');
      shape('M12 12q3-10 13-8 8 6-1 16-5 4-12-8z', '#d8dfba');
      for (const d of ['M14 10q6 4 11 5', 'M17 6q3 9 6 12', 'M13 12l9-7', 'M16 17l11-8'])
        line(d, '#91a791', 0.8);
      oval(19, 9, 7.7, 4.5, 'rgba(113,162,148,.25)', -0.45, true);
      break;
    case 'sling':
      shape('M13 28l2-14-7-7q-1-4 2-4l8 8 6-8q3-1 3 2l-8 11-1 13z', oak);
      line('M9 6q7 8 15-2', '#a56452', 2);
      line('M13.7 24l4.3 1m-3.8-4 4.2 1', cream);
      break;
    case 'swimwear':
      shape('M10 3l4 1q-1 5 2 6 4-1 3-6l4-1q0 7 3 11l-4 5 1 8-5 2-3-6-2 6-5-2 2-9-3-4q4-5 3-11z', sea);
      line('M12 5l-1 8m9-8 2 8', gold, 2);
      line('M16 11v8', cream, 1.6);
      break;
    case 'apple':
      shape('M16 11q-8-7-12 3-2 9 6 13 3 2 6 0 6 4 11-5 5-11-3-13-4-1-8 2z', '#d87a61');
      line('M16 12q-1-6 4-9', ink, 2);
      shape('M16 8Q7 10 7 4q6-2 9 4z', leaf);
      line('M8 15q1-3 4-3', '#f5b68d', 2);
      break;
    case 'wood':
      for (const [x, y] of [
        [2, 17],
        [9, 21],
        [5, 12],
      ]) {
        shape('M' + x + ' ' + y + 'l16-7q5-1 6 6l-15 8q-6 2-7-7z', oak);
        oval(x + 3.5, y + 3.7, 3.3, 4.4, '#ebc488', -0.4, true);
        line('M' + (x + 7) + ' ' + y + 'l10-4', '#88634b');
      }
      break;
    case 'ore':
    case 'unassessed':
      shape('M3 21l5-11 11-5 8 7 2 11-11 5-13-3z', id === 'ore' ? '#9eaaa2' : '#b39a81');
      shape('M8 10l9 3 2-8z', id === 'ore' ? '#c3c9b6' : '#d9ba96', null);
      line('M4 21l11-1 3 7m-3-7 2-7 10-1', '#7b8378');
      if (id === 'ore') line('M8 18l3-3 3 1m7 4 4-2', cream, 1.6);
      else line('M10 21q1-10 8-6 4 4 0 5-2 1-3-2', '#f4d8a9', 1.75);
      break;
    case 'seed':
      shape('M7 5l18-1 1 23-19 1z', '#eacb8f');
      line('M8 9l16-1m-16 16 16-1', '#a07d56');
      oval(16, 17, 4, 5.5, oak, 0.52, true);
      line('M12 20l6-7', cream);
      break;
    case 'crop':
      leaves(16, 12);
      shape('M7 17q2-6 10-6 9 0 9 7-2 8-11 10l-3 2 1-4q-8-3-6-9z', gold);
      line('M10 18q0-3 4-4', cream, 2);
      break;
    case 'daisy':
      daisy('#efd17c');
      break;
    case 'rose':
      daisy('#e598a0');
      break;
    case 'hybrid':
      daisy('#f4b57b');
      break;
    case 'sapling':
      shape('M6 25q1-6 10-7 8 0 11 7-9 6-21 0z', '#a58560');
      shaft('M16 23q2-9-1-15');
      leaves(16, 13);
      break;
    case 'bait':
      shape('M6 15q-4-7 2-10l17 1q4 4 0 10l1 9q-11 5-21-1z', '#dcb985');
      line('M5 11q11 3 20 0', oak, 2);
      oval(15.5, 20, 6, 3.6, '#f4dfaa');
      line('M11 20q1-3 4 0t5-1', '#b2765e', 1.6);
      break;
    case 'fish':
      shape('M9 14L3 9l1 7-1 7 6-3q9 8 20-3-7-10-20-3z', '#88ada0');
      shape('M12 12l5-6 5 6z', gold);
      line('M12 17q4 2 8 .5', cream, 1.8);
      oval(24, 15.5, 1.3, 1.3, ink);
      line('M10 21l4 5 3-4', oak, 1.5);
      break;
    case 'bug':
      shape('M15 16Q9 5 4 7q-2 9 7 12-8 2-4 7 6 1 9-7 5 9 10 6 3-4-4-7 9-4 7-12-7-2-13 10z', '#a8c990');
      line('M16 12v9m-1-8-3-5m5 5 3-6', ink, 1.6);
      for (const x of [8, 24]) oval(x, 13, 2.4, 2.2, cream);
      break;
    case 'creature':
    case 'fossil':
    case 'shell': {
      if (id === 'shell') {
        shape('M14 27Q-1 18 4 11q1-5 6-4 2-5 6-3 5-3 8 2 5 0 5 7 3 7-11 14z', '#e3b8a3');
        for (const d of ['M16 25L7 12', 'M16 25l-4-17', 'M17 25l3-17', 'M17 25l8-13']) line(d, '#be937d');
      } else {
        shape('M5 23q-6-9 4-16 12-7 18 5 5 13-10 15l-8-2-5 2z', id === 'creature' ? blush : '#bdac90');
        line('M7 23q14 4 17-7 0-8-8-8-9 1-8 9 2 7 9 5 7-4 2-9-6-4-7 2 0 4 4 3', cream, 2.2);
      }
      break;
    }
    case 'present':
      shape('M4 12l12-4 12 4v13l-13 4-11-4z', '#e4ba84');
      shape('M4 12l11 4 13-4v4l-13 4-11-4z', blush);
      line('M16 15v12m-6-18q-3-8 4-4l2 5q2-9 7-6 3 3-7 7', '#c96f62', 2.5);
      break;
    case 'art':
      shape('M3 6l25-2 1 21-25 3z', oak);
      shape('M6 9l19-2 1 15-19 2z', '#9cc3b4');
      shape('M7 20l7-8 5 4 5-6 2 12-19 2z', '#689886', null);
      oval(11, 11, 2, 2, cream);
      break;
    case 'dye':
      shape('M12 5h9v6q6 3 5 12-2 6-12 5-10-1-8-9 1-6 7-9z', blue);
      shape('M11 4h11v5H11z', oak);
      shape('M9 17h14v7H9z', cream);
      oval(16, 20.5, 3.3, 2.6, blue);
      break;
    case 'chair':
    case 'blue-chair': {
      const c = id === 'chair' ? oak : blue;
      line('M8 15v12m13-13 2 13', ink, 3.4);
      shape('M7 4l14-1 1 14-14 1z', c);
      pathSlats();
      shape('M8 16l14-1 6 4-15 3-7-3z', c);
      line('M13 22v7m13-9-1 6', ink, 2.8);
      break;
    }
    case 'table':
      for (const d of ['M6 15v11', 'M14 18v11', 'M26 13v11']) shaft(d);
      shape('M3 11l15-5 12 6-16 7-11-5z', oak);
      line('M7 11l12-3', cream);
      break;
    case 'lamp':
      oval(16, 26, 7.5, 2.4, oak, 0, true);
      shaft('M16 25V10');
      shape('M11 4q5-2 10 0l6 12q-12 5-22 0z', gold);
      line('M12 7l-3 8', cream, 1.6);
      break;
    case 'dish':
      shape('M3 16h26q-1 12-13 13Q5 27 3 16z', sea);
      oval(16, 16, 13, 4.3, cream, 0, true);
      oval(16, 16.4, 10, 2.7, gold);
      for (const x of [11, 19]) oval(x, 15.7, 2, 0.85, leaf, -0.4);
      line('M12 10q-3-4 1-6m6 6q-3-4 0-6', '#ab9e7e');
      break;
    case 'ticket':
      shape('M3 12l23-7 3 7q-5 1-4 4t5 2l1 3-24 7-1-4q4-1 3-4t-5-2z', cream);
      line('M9 13l7-2m-6 5 8-2m3-5 3 10', sea, 1.6);
      break;
    case 'festival-token':
      shape('M15 3l9 3 5 9-3 9-10 5-10-4-4-10 4-9z', gold);
      shape('M16 7l2.5 5 6 .5-4.5 4 1.2 6-5.2-3-5.4 3 1.2-6-4.1-4 6-.5z', '#e9a562');
      oval(15, 14, 1.4, 1.3, cream);
      break;
    case 'fence-kit':
      for (const x of [7, 14, 21]) shape('M' + x + ' 27V8l2-5 3 5v19z', '#d2a879');
      for (const y of [12, 21]) line('M4 ' + y + 'l24-2', oak, 3.6);
      break;
    case 'lost-pouch':
      shape('M8 9l-2-5q9 4 19-1l-3 7q9 10 4 15-8 6-19 1-7-6 1-17z', blush);
      line('M9 10q6 3 13 0l5 4', cream, 2);
      shape('M14 18l3-3 4 3-4 5z', gold);
      break;
    default:
      return false;
  }
  return true;
  function pathSlats() {
    line('M11 7v7m4-8v8m4-8v7', cream, 1.15);
  }
}
export function itemIconURL(def) {
  if (!def || !Object.hasOwn(lifeItems, def.id) || def.icon !== lifeItems[def.id].icon) return null;
  if (images.has(def.id)) return images.get(def.id);
  const canvas = document.createElement('canvas');
  canvas.width = 72;
  canvas.height = 72;
  if (!illustrate(def.id, canvas.getContext('2d'))) return null;
  const url = canvas.toDataURL('image/png');
  images.set(def.id, url);
  return url;
}
export function itemIcon(def) {
  const url = itemIconURL(def);
  const node = document.createElement(url ? 'img' : 'span');
  node.className = 'item-icon';
  node.setAttribute('aria-hidden', 'true');
  if (url) {
    node.src = url;
    node.alt = '';
    node.width = 28;
    node.height = 28;
  } else node.textContent = def?.icon || '•';
  return node;
}

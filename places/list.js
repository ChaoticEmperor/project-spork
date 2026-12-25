// list.js — the menu: which places there are, in which order. Each one lives in worlds/<id>.js and is only loaded when it is opened.
// Three colours for the card while its little picture (shots/<id>.jpg) is loading: sky, ground, landmark.
export const GROUPS = ['Wild', 'Built', 'Inside and below', 'Far out'];
const place = (id, name, group, line, colours) => ({ id, name, group, line, colours });
export const PLACES = [
  place('forest', 'Forest', 0, 'Soft hills, a stream, a fallen tree', ['#cfe3d3', '#6f8f4a', '#2c7f6f']),
  place('canyon', 'Desert canyon', 0, 'Striped walls, slopes, a ledge', ['#6fbcc4', '#dba07a', '#c27a5e']),
  place('lake', 'Frozen lake', 0, 'Ice under snowfall', ['#e9f3f4', '#bfe0e6', '#2c7f6f']),
  place('beach', 'Beach and pier', 0, 'Sand, waves, missing planks', ['#cfe3d3', '#edc9a0', '#d9573f']),
  place('jungle', 'Jungle temple', 0, 'A stepped pyramid in green haze', ['#9fc7a0', '#6f8f4a', '#a89f98']),
  place('rice', 'Rice terraces', 0, 'Wet steps up a hillside', ['#ffdfb3', '#8fae5d', '#6fbcc4']),
  place('farm', 'Farm village', 1, 'Fences, hay, a windmill', ['#ffdfb3', '#e7bd8f', '#d9573f']),
  place('market', 'Night market', 1, 'Stalls and lanterns in the rain', ['#1b2430', '#5f6470', '#f3b229']),
  place('roofs', 'Rooftops', 1, 'Gaps, planks, low walls at dusk', ['#e79a78', '#cf8a68', '#1f6f78']),
  place('site', 'Building site', 1, 'Scaffolding under a yellow crane', ['#cfe3d3', '#e7bd8f', '#f3b229']),
  place('harbour', 'Harbour', 1, 'A maze of containers in the fog', ['#c3cdcb', '#a89f98', '#d9573f']),
  place('house', 'House', 2, 'Rooms, doors, evening lamps', ['#ffdfb3', '#b07a52', '#fff3df']),
  place('cave', 'Crystal cave', 2, 'Uneven floor, glowing stones', ['#141a22', '#5f6470', '#7fe0d8']),
  place('metro', 'Metro station', 2, 'A platform edge and a train', ['#fff3df', '#1f6f78', '#f3b229']),
  place('dungeon', 'Old dungeon', 2, 'Rooms, halls and torches', ['#26232b', '#5f6470', '#d9573f']),
  place('volcano', 'Volcano', 3, 'Stepping stones over lava', ['#5d2a33', '#26232b', '#d9573f']),
  place('islands', 'Floating islands', 3, 'Bridges over nothing', ['#cfe3d3', '#2c7f6f', '#cf8a68']),
  place('moon', 'Moon base', 3, 'Craters, domes, a black sky', ['#26232b', '#b9b2ad', '#fff3df']),
];
export const load = (id) => import(`./worlds/${id}.js`).then((m) => m.default);

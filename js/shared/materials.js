// Every block in the game. One block is half a metre across.
// Colours: a = body, b = light accent, c = dark accent. "style" picks the
// surface pattern in js/gfx/shaders-surface.js.
function LL_MATERIALS(LL) {
  "use strict";
  const STYLE = {
    turf: 0, strata: 1, bark: 2, plank: 3, ashlar: 4, shingle: 5, leaf: 6, crystal: 7,
    cloth: 8, sand: 9, window: 10, plaster: 11, cobble: 12, copper: 13, lamp: 14, soil: 15,
    snow: 16, fall: 17, thatch: 18, moss: 19, brass: 20, brick: 21, water: 22,
  };
  const list = [];
  const M = {};
  const byId = new Array(256).fill(null);

  function add(id, key, name, group, style, a, b, c, o) {
    const m = Object.assign(
      { id, key, name, group, style: STYLE[style], a, b, c, rough: 0.9, metal: 0, trans: 0, glow: 0,
        emit: null, leaf: 0, opaque: 1, solid: 1 }, o || {});
    list.push(m);
    byId[id] = m;
    M[key] = id;
  }

  M.air = 0;
  add(1, "water", "Water", "", "water", "#1d5a66", "#2f8790", "#0d2f3c", { opaque: 0, solid: 0, rough: 0.05 });

  // ground
  add(2, "turf", "Meadow turf", "Earth", "turf", "#6f9640", "#97b553", "#4b7232", { trans: 0.15 });
  add(3, "loam", "Loam", "Earth", "soil", "#6d4c36", "#87634a", "#4c3428");
  add(4, "umber", "Umber clay", "Earth", "strata", "#99694a", "#bb8b63", "#6f4a35");
  add(8, "sand", "Dune sand", "Earth", "sand", "#d8be8c", "#ecd9ae", "#b6986a");
  add(9, "shingle", "Shore pebbles", "Earth", "cobble", "#8b8c8f", "#b7b3ab", "#5d6067");
  add(10, "rime", "Rime", "Earth", "snow", "#e6edf5", "#ffffff", "#bccbdd", { rough: 0.6 });
  add(15, "path", "Trodden path", "Earth", "soil", "#a5825a", "#c2a075", "#7f6042");
  add(16, "bed", "Flower bed", "Earth", "soil", "#5a4030", "#75543d", "#3f2c22");
  add(7, "moss", "Mosscap", "Earth", "moss", "#5f7a3a", "#8a9f4b", "#3f552c", { trans: 0.1 });

  // stone
  add(5, "slate", "Slate", "Stone", "strata", "#5a606c", "#7b818c", "#3a3e49", { rough: 0.78 });
  add(6, "fell", "Fellstone", "Stone", "strata", "#8b8175", "#aa9d8b", "#5e564c", { rough: 0.85 });
  add(11, "night", "Nightstone", "Stone", "strata", "#33364a", "#4b5069", "#20222f", { rough: 0.7 });
  add(12, "chalk", "Chalk", "Stone", "strata", "#b9a88a", "#d6c7aa", "#8a7a60");
  add(40, "ashlar", "Dressed stone", "Stone", "ashlar", "#b7aa95", "#d2c7b1", "#857a69", { rough: 0.82 });
  add(41, "cobble", "Fieldstone", "Stone", "cobble", "#7d7a77", "#a19c94", "#524f50", { rough: 0.85 });
  add(42, "brick", "Rose brick", "Stone", "brick", "#ad6455", "#c98472", "#7c4239");
  add(49, "plaster", "Cream plaster", "Stone", "plaster", "#e5d4b4", "#f3e7cd", "#c0a985");
  add(50, "lime", "Limewash", "Stone", "plaster", "#ebe6dc", "#faf7f0", "#c5bdb0");
  add(51, "basalt", "Basalt tile", "Stone", "ashlar", "#474a56", "#626674", "#2d2f39", { rough: 0.55 });

  // timber
  add(20, "firbark", "Fir bark", "Timber", "bark", "#5f4636", "#7f604a", "#3b2a21");
  add(21, "oakbark", "Umberwood bark", "Timber", "bark", "#6e543f", "#927357", "#443226");
  add(22, "silverbark", "Silverbark", "Timber", "bark", "#cfc7ba", "#eee8dd", "#77695f");
  add(23, "pitch", "Pitch plank", "Timber", "plank", "#4b382d", "#67503f", "#30231c");
  add(24, "honey", "Honey plank", "Timber", "plank", "#b9854d", "#d6a468", "#865a31");
  add(25, "ashen", "Ash plank", "Timber", "plank", "#c4ae8d", "#dccaac", "#94805f");
  add(26, "tealwood", "Teal plank", "Timber", "plank", "#3f8783", "#62aaa2", "#27595a");
  add(27, "coralwood", "Coral plank", "Timber", "plank", "#d2705b", "#e8937b", "#9b4a3d");
  add(28, "ochrewood", "Ochre plank", "Timber", "plank", "#d69f42", "#ecbf69", "#9e702a");
  add(29, "indigowood", "Indigo plank", "Timber", "plank", "#4b568f", "#6d79b1", "#323a66");
  add(30, "beam", "Dark beam", "Timber", "bark", "#4d372a", "#6a4e3b", "#2f211a");

  // roofs
  add(43, "verdigris", "Verdigris copper", "Roofs", "copper", "#5fa595", "#8fcbb8", "#3a6f69", { rough: 0.42, metal: 0.35 });
  add(44, "slateroof", "Slate scales", "Roofs", "shingle", "#59657f", "#7a87a1", "#3a4358", { rough: 0.6 });
  add(45, "saffronroof", "Saffron scales", "Roofs", "shingle", "#d29338", "#eab75f", "#996325", { rough: 0.7 });
  add(46, "tealroof", "Teal scales", "Roofs", "shingle", "#3d8280", "#61a69f", "#265557", { rough: 0.6 });
  add(47, "coralroof", "Coral scales", "Roofs", "shingle", "#c4614f", "#de8570", "#8d3f35", { rough: 0.7 });
  add(48, "thatch", "Thatch", "Roofs", "thatch", "#b7995a", "#d6bb7c", "#86693a");
  add(64, "brass", "Brass", "Roofs", "brass", "#c8973f", "#f0cb74", "#7d5a24", { rough: 0.3, metal: 0.85 });

  // cloth
  add(60, "canvas", "Sailcloth", "Cloth", "cloth", "#eadfc6", "#f8f0de", "#c6b793", { trans: 0.5 });
  add(61, "coralcloth", "Coral cloth", "Cloth", "cloth", "#d9604f", "#ee8672", "#a24035", { trans: 0.5 });
  add(62, "tealcloth", "Teal cloth", "Cloth", "cloth", "#3b8f8d", "#5fb5ac", "#266263", { trans: 0.5 });
  add(63, "goldcloth", "Saffron cloth", "Cloth", "cloth", "#e0a23a", "#f4c569", "#a87227", { trans: 0.5 });

  // light
  add(52, "lantern", "Paper lantern", "Light", "lamp", "#ffb45c", "#ffe0a3", "#d9762f", { glow: 0.62, emit: [15, 10, 4], rough: 1 });
  add(53, "window", "Lit window", "Light", "window", "#ffc06a", "#ffe6b0", "#4a3527", { glow: 0.5, emit: [11, 7, 3], rough: 0.4 });
  add(54, "tide", "Tide crystal", "Light", "crystal", "#42cfd0", "#b9fff2", "#17708a", { glow: 0.34, emit: [2, 10, 12], rough: 0.15 });
  add(55, "dusk", "Dusk crystal", "Light", "crystal", "#a878f0", "#e8d0ff", "#4f35a0", { glow: 0.36, emit: [9, 4, 14], rough: 0.15 });
  add(56, "ember", "Ember crystal", "Light", "crystal", "#ff7a2c", "#ffd58a", "#a92f12", { glow: 0.7, emit: [15, 7, 2], rough: 0.25 });
  add(57, "glowcap", "Glowcap", "Light", "moss", "#5fd9d2", "#c8fff0", "#2b7f95", { glow: 0.19, emit: [3, 11, 12], rough: 0.6 });
  add(58, "beacon", "Beacon glass", "Light", "lamp", "#ffd98c", "#fff6dc", "#f0a545", { glow: 1, emit: [15, 13, 8], rough: 0.2 });
  add(13, "amber", "Amber seam", "Light", "crystal", "#f0922c", "#ffd27a", "#7a3c18", { glow: 0.55, emit: [13, 8, 2], rough: 0.3 });
  add(14, "glowmoss", "Glowmoss", "Light", "moss", "#3fa57f", "#8ff2c0", "#22664f", { glow: 0.16, emit: [2, 8, 5] });

  // leaves ("leaf" is the leaf-spray picture used for the fluff)
  add(32, "needle", "Fir needles", "Leaf", "leaf", "#3f6a48", "#648f5a", "#274634", { leaf: 1, trans: 0.35 });
  add(33, "broad", "Broadleaf", "Leaf", "leaf", "#5f8f37", "#93b650", "#3b6429", { leaf: 2, trans: 0.6 });
  add(34, "blush", "Blush blossom", "Leaf", "leaf", "#f0948f", "#ffc9bb", "#c55f72", { leaf: 3, trans: 0.7 });
  add(35, "pale", "Pale blossom", "Leaf", "leaf", "#fbd9c4", "#fff4e6", "#e5a596", { leaf: 3, trans: 0.7 });
  add(36, "goldleaf", "Gold leaf", "Leaf", "leaf", "#dc9f33", "#f7cb5e", "#a8651f", { leaf: 2, trans: 0.7 });
  add(37, "willow", "Willow leaf", "Leaf", "leaf", "#8aa84a", "#bfd077", "#5d7a35", { leaf: 4, trans: 0.65 });
  add(38, "rowan", "Rowan leaf", "Leaf", "leaf", "#c4502f", "#ea8447", "#85301f", { leaf: 2, trans: 0.7 });
  add(39, "hangleaf", "Hangleaf", "Leaf", "leaf", "#3c7044", "#74a556", "#234832", { leaf: 4, trans: 0.5 });

  // moving water on cliffs
  add(17, "fall", "Falling water", "", "fall", "#bfe0e6", "#ffffff", "#6fa9bb", { rough: 0.2 });
  add(59, "stalk", "Glowcap stalk", "Earth", "plaster", "#d9d0dd", "#f2ecf3", "#9a8fa8", { trans: 0.4 });

  // a beacon that has gone out; lighting it swaps these blocks for beacon glass
  add(65, "cold", "Cold beacon", "", "lamp", "#6f7f95", "#a9bacb", "#46536a", { glow: 0.03, rough: 0.12 });

  // helpers the world uses, never shown in the pattern book
  add(90, "airwarm", "", "", "lamp", "#000", "#000", "#000", { opaque: 0, solid: 0, emit: [15, 10, 4], hidden: 1 });
  add(91, "airteal", "", "", "lamp", "#000", "#000", "#000", { opaque: 0, solid: 0, emit: [2, 12, 10], hidden: 1 });
  add(92, "airember", "", "", "lamp", "#000", "#000", "#000", { opaque: 0, solid: 0, emit: [15, 6, 1], hidden: 1 });
  add(93, "ghost", "", "", "lamp", "#000", "#000", "#000", { opaque: 0, solid: 1, hidden: 1 });

  // small things you can place: no block, just a model
  const small = (id, key, name, a, o) =>
    add(id, key, name, "Growing", "leaf", a, a, a, Object.assign({ opaque: 0, solid: 0, prop: 1 }, o || {}));
  small(128, "lamp", "Hanging lantern", "#ffb45c", { group: "Light", emit: [15, 10, 4] });
  small(129, "bell", "Bellspire", "#9a7be0");
  small(130, "daisy", "Moon daisy", "#fff3df");
  small(131, "cup", "Firecup", "#f2643f");
  small(132, "puff", "Puffball", "#d8c4f0");
  small(133, "fern", "Fern", "#5f9648");
  small(134, "reed", "Reed", "#a9a35a");
  small(135, "cap", "Little glowcap", "#6fe0d8", { emit: [1, 6, 6] });
  small(136, "vine", "Glow vine", "#8fd06a", { emit: [7, 6, 1] });

  // seeds: plant one and a whole tree grows
  const seed = (id, key, name, a, tree) =>
    add(id, key, name, "Seeds", "leaf", a, a, a, { opaque: 0, solid: 0, prop: 1, tree });
  seed(140, "seedfir", "Fir seed", "#3f6a48", "fir");
  seed(141, "seedbroad", "Broadleaf seed", "#6f9b3f", "broad");
  seed(142, "seedblush", "Blush seed", "#f0948f", "blush");
  seed(143, "seedbirch", "Goldbirch seed", "#dc9f33", "birch");
  seed(144, "seedwillow", "Willow seed", "#8aa84a", "willow");

  // lookup tables for the hot loops
  const OPAQUE = new Uint8Array(256), SOLID = new Uint8Array(256), LEAF = new Uint8Array(256);
  const EMIT = new Uint16Array(256), PROP = new Uint8Array(256), HIDDEN = new Uint8Array(256);
  for (const m of list) {
    OPAQUE[m.id] = m.opaque;
    SOLID[m.id] = m.solid;
    LEAF[m.id] = m.leaf;
    PROP[m.id] = m.prop ? 1 : 0;
    HIDDEN[m.id] = m.hidden ? 1 : 0;
    if (m.emit) EMIT[m.id] = m.emit[0] | (m.emit[1] << 4) | (m.emit[2] << 8);
  }
  Object.assign(LL, { MATS: list, MAT: byId, M, OPAQUE, SOLID, LEAF, EMIT, PROP, HIDDEN, STYLE });
}

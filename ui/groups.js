// The order the groups are listed in (a design's "group"; others last). Yours are the ones a person made. (Apart from
// the names in content.js: the website's script has this from the start, and those only with the menu.)
export const GROUP_ORDER = ['Yours', 'Originals', 'Critters', 'Monsters', 'Objects', 'Holidays', 'Apps', 'Mascots', 'Classics', 'Mythology'];
export const groupOf = design => design.group || 'Others';

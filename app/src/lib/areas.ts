// Which group a neighbourhood belongs to, by its name: Gulberg holds Gulberg II and Gulberg III. The server
// says it for real cafés (private.area_group, where the team can correct one); the invented city uses this.

const PART =
  /(^|[\s,/-]+)((phase|block|sector)[\s.-]*([0-9]{1,3}[a-z]?|[ivx]+|[a-z]{1,2}[0-9]{0,2})|ph[\s.-]*[0-9]{1,2})(?![a-z0-9])/gi;
const PART_BEFORE = /[\s,/-]+[a-z]{1,2}[0-9]{0,2}[\s-]+block(?![a-z0-9])/gi;
const NUMBER = /[\s,/-]+([0-9]{1,3}[a-z]?|[ivx]+)$/i;
const ends = (text: string) => text.replace(/^[ ,/-]+|[ ,/-]+$/g, '');

/** The name without its number, phase, block or sector; as it is when nothing else is left. */
export const areaGroup = (area: string): string =>
  ends(ends(area.replace(PART, ' ').replace(PART_BEFORE, ' ')).replace(NUMBER, '')) || area;

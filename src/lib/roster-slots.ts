export type SlotMember = { profile_id: string | null; nickname: string; position: number };
export const ROSTER_SLOTS = [0, 1, 2, 3, 4, 5, 6];
export function slotLabel(slot: number) {
  return slot < 5 ? `Основа · место ${slot + 1}` : `Запас · место ${slot - 4}`;
}
export function defaultMoveTarget(member: SlotMember, members: SlotMember[]) {
  const candidates = member.position < 5 ? [5, 6] : [0, 1, 2, 3, 4];
  return candidates.find(slot => !members.some(m => m.position === slot)) ?? member.position;
}
export function moveHint(member: SlotMember, target: number, members: SlotMember[]) {
  const other = members.find(m => m.position === target && m.profile_id !== member.profile_id);
  return other ? `Обмен местами с ${other.nickname}` : `Свободное место: ${slotLabel(target)}`;
}
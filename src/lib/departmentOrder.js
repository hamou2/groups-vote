// قبل بداية التصويت محدش المفروض يعرف ترتيب الأقسام اللي المسؤول رتبه.
// بنعرضهم بترتيب محايد ثابت لكل تصويت: نفس الترتيب لكل الزوار، ومش هو ترتيب الإدارة.
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function neutralDepartmentOrder(departments, pollId) {
  return [...(departments || [])].sort(
    (a, b) => hash(`${pollId}:${a.id}`) - hash(`${pollId}:${b.id}`)
  );
}

export function departmentsForDisplay(departments, poll) {
  const list = departments || [];
  if (poll && poll.status === 'scheduled') {
    return neutralDepartmentOrder(list, poll.id);
  }
  return list;
}
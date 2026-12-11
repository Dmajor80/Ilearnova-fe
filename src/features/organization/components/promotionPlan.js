import { GRADUATE, STAY } from "@/api/promotionApi";

/** The pupils' outcome under the plan: `{ promoted, stayed, graduated, unplanned }`. */
export function planCounts(classes, plan, exceptions) {
  const seen = new Set();
  const counts = { promoted: 0, stayed: 0, graduated: 0, unplanned: 0 };
  classes.forEach((c) =>
    c.students.forEach((s) => {
      if (seen.has(s.student_id)) return;
      seen.add(s.student_id);
      const to = exceptions[s.student_id] || plan[c.id];
      if (!to) counts.unplanned += 1;
      else if (to === GRADUATE) counts.graduated += 1;
      else if (to === STAY || to === c.id) counts.stayed += 1;
      else counts.promoted += 1;
    })
  );
  return counts;
}

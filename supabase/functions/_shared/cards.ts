// What a card payment will be, for notes and reminders. Same order as the app's forecast:
// a plan set for that month, then the card's set monthly payment (never more than the statement),
// then the statement itself.
// deno-lint-ignore-file no-explicit-any
export function cardPayAmt(c: any, st: any): number | null {
  const plan = st && st.plan != null && st.plan !== "" ? +st.plan : null, fixed = +(c && c.fixedPay) || 0;
  return plan != null ? plan : fixed > 0 ? (st && +st.amt ? Math.min(fixed, +st.amt) : fixed) : st ? +st.amt || null : null;
}

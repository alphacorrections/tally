import { cardPayAmt } from "./cards.ts";

function eq(a: unknown, b: unknown, msg: string) { if (a !== b) throw new Error(msg + ": " + a + " != " + b); }

Deno.test("card payment amount follows the plan, then the set monthly payment, then the statement", () => {
  eq(cardPayAmt({ fixedPay: 200 }, { amt: 900 }), 200, "set monthly payment beats the statement");
  eq(cardPayAmt({ fixedPay: 200 }, { amt: 900, plan: 350 }), 350, "a plan for that month beats both");
  eq(cardPayAmt({}, { amt: 900 }), 900, "no set payment: the statement");
  eq(cardPayAmt({ fixedPay: 200 }, { amt: 120 }), 120, "never more than the statement");
  eq(cardPayAmt({ fixedPay: 200 }, null), 200, "no statement yet: the set payment");
  eq(cardPayAmt({ fixedPay: "" }, null), null, "nothing known");
  eq(cardPayAmt({ fixedPay: 200 }, { amt: 900, plan: 0 }), 0, "a plan of zero is still a plan");
  eq(cardPayAmt({ fixedPay: 200 }, { amt: 900, plan: "" }), 200, "an empty plan is no plan");
});

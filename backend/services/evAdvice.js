const catalog = require('../../shared/ev-catalog.json');
const rules = require('../../shared/ev-advice.json');
const { priceLine, budgetFrom, subtypeFrom, normalizeQuestion } = require('./evConversation');
const matches = (key, text) => new RegExp(rules[key], 'i').test(text);
const capacity = v => Number(String(v.battery_capacity || '').match(/([\d.]+)\s*kWh/i)?.[1]) || 0;
const range = v => Number(String(v.electric_range || '').match(/[\d.]+/)?.[0]) || 0;
const amount = v => Number(v.price_reference?.amount_inr) || 0;
const money = n => `₹${n.toLocaleString('en-IN')}`;

function categoryFrom(text, recommendation = false) {
  return matches('two', text) || (recommendation && /\b(two|2)\s+vehicles?\b/i.test(text)) ? 'two_wheeler'
    : matches('four', text) || (recommendation && /\b(four|4)\s+vehicles?\b/i.test(text)) ? 'four_wheeler' : null;
}

// Reconstruct a bounded conversation state using USER turns only, never assistant claims.
// Short clarifications continue the active request; unrelated topics discard its constraints.
function recommendationState(question, history, identify) {
  const empty = (category = null, language = 'en') => ({ active: false, category, budget: null, vehicle_subtype: null, criteria: '', vehicles: [], language, shopping: false });
  let state = empty();
  const turns = [...(Array.isArray(history) ? history : []).filter(h => h.role === 'user').slice(-10), { content: question }];
  for (const turn of turns) {
    const raw = String(turn.content || '').trim();
    const text = normalizeQuestion(raw);
    const wantsRecommendation = matches('recommend', text);
    const category = categoryFrom(text, wantsRecommendation);
    const budget = budgetFrom(text);
    const explicit = identify(text).vehicles;
    const hasVehicle = category || explicit.length || matches('vehicle', text);
    const shopping = hasVehicle && !matches('purchase_steps', text) && (matches('purchase', text) || /\bgood\b/.test(text) || (matches('acquire', text) && !/info|details?|baare|about/.test(text)) || (matches('buy_request', text) && (category || matches('preference', text))));
    const rec = shopping || (wantsRecommendation && (hasVehicle || /battery|range|charg/i.test(text) || matches('recommend_followup', text)));
    const short = text.split(/\s+/).length <= 10;
    const namedReply = explicit.length > 0 && !/\b(show|list|give|data|compare|which|price|prices|range|battery|charging|details|models)\b/i.test(text);
    const clarify = matches('clarifier', text) || (short && (budget !== null || namedReply || (state.active && matches('recommend_followup', text))));
    if (matches('greeting', text) || (!rec && !clarify)) {
      state = empty(category);
      continue;
    }
    if (category && state.category && category !== state.category) {
      state = empty(category, state.language);
    }
    if (rec || (category && matches('clarifier', text)) || (state.active && clarify)) {
      state.active = true;
      state.shopping = state.shopping || Boolean(shopping);
      state.category = category || state.category;
      if (category) state.vehicle_subtype = subtypeFrom(text);
      if (budget !== null) state.budget = budget;
      if (explicit.length) state.vehicles = explicit;
      if (matches('preference', text) && (/range|battery|charg/i.test(text) || !state.criteria)) state.criteria = text;
      if (matches('hinglish', raw)) state.language = 'hi';
    }
  }
  return state;
}

function recommendationAnswer(state) {
  const hi = state.language === 'hi';
  const { category, budget } = state;
  const scope = state.vehicles.length ? state.vehicles : catalog.vehicles.filter(v => /India/.test(v.market || ''));
  const pool = scope.filter(v => (!category || v.vehicle_type === category) && (!state.vehicle_subtype || v.vehicle_subtype === state.vehicle_subtype) && !['unverified-name','racing-platform','demonstration-reference','announced-reference','prebooking-closed'].includes(v.model_status));
  if (!category && !state.vehicles.length) return {
    vehicles: [], answer: `${budget ? (hi ? `${money(budget)} budget samajh gaya. ` : `Got it — your budget is ${money(budget)}. `) : hi ? 'Bilkul! Budget-friendly EV shortlist karne mein help karunga. ' : ''}${hi ? 'Aap scooter/bike dekh rahe hain ya electric car?' : 'Are you looking for a scooter or a car?'}`
  };
  if (state.shopping && budget === null && !state.vehicles.length) return { vehicles: [], answer: hi
    ? `${category === 'two_wheeler' ? 'Two-wheeler' : 'Electric car'} ke options shortlist karne ke liye aapka total budget kitna hai? Jaise ${category === 'two_wheeler' ? '₹80,000 ya ₹1 lakh' : '₹8 lakh ya ₹12 lakh'}; ismein on-road kharcha bhi sochiye.`
    : `What is your total budget for the ${category === 'two_wheeler' ? 'two-wheeler' : 'electric car'}? Include the on-road cost when setting your limit.` };
  const byRange = matches('range', state.criteria);
  const byCharging = !byRange && matches('charging', state.criteria) && !matches('battery', state.criteria);
  const score = v => byRange ? range(v) : byCharging ? (v.charging_0_80_minutes ? 10000 - v.charging_0_80_minutes : 0) : capacity(v);
  const sorted = [...pool].sort((a,b) => score(b) - score(a));
  let vehicles; let confirmed = [];
  const priceFocus = /price|budget|cost|affordable|cheapest|sast/i.test(state.criteria);
  if (budget !== null) {
    // Filter on dated advertised prices; unknown prices are explicitly separate quote candidates.
    confirmed = sorted.filter(v => amount(v) > 0 && amount(v) <= budget).slice(0,3);
    vehicles = [...confirmed, ...sorted.filter(v => !amount(v)).slice(0, confirmed.length ? 1 : 2)];
  } else {
    const known = sorted.filter(v => capacity(v));
    const selected = priceFocus && known.length > 5 ? [...known.slice(-3).reverse(), ...known.slice(0,2)] : known.slice(0,5);
    vehicles = [...selected, ...pool.filter(v => !capacity(v)).slice(0, Math.max(0,5-selected.length))];
  }
  if (state.shopping && budget !== null && !confirmed.length) return { vehicles: [], answer: hi
    ? `${money(budget)} ke andar is reference data mein confirmed-price match nahi mila. Iska matlab market mein EV available nahi hai, aisa nahi hai. Bina verified price ke koi model budget mein fit batana sahi nahi hoga; exact on-road quote showroom se confirm karna hoga. Aap kis city mein kharidna chahte hain?`
    : `There is no verified-price match within ${money(budget)} in the available reference data. This does not mean no EV is available in the market. A showroom quote is needed before calling a model a budget match. Which city will you buy in?` };
  let answer;
  if (budget !== null && confirmed.length) {
    answer = hi ? `${money(budget)} budget ke aas-paas main **${confirmed[0].make} ${confirmed[0].model}** ko shortlist karunga. Iska advertised reference price budget mein hai; on-road quote confirm karna hoga.`
      : `Near ${money(budget)}, I would shortlist **${confirmed[0].make} ${confirmed[0].model}** first from the priced records available. Its advertised reference price fits; the final on-road cost still needs confirmation.`;
  } else if (budget !== null) {
    answer = hi ? `${money(budget)} ke andar confirmed-price match is catalog mein nahi mila. Ye models compare kar sakte ho, lekin inhe budget ke andar assume mat karo:`
      : `I do not have a confirmed-price match within ${money(budget)} in this catalog. These are models to request quotes for, not confirmed options within your budget:`;
  } else {
    answer = hi ? 'Main in models se comparison shuru karunga. Battery capacity ke saath practical range, charging aur service support dekho:'
      : 'I would start by comparing these models. Look at usable range, charging and service support alongside battery capacity:';
  }
  for (const v of vehicles) {
    const missing = hi ? 'is catalog mein confirmed nahi' : 'not confirmed in this catalog';
    answer += `\n\n**${v.make} ${v.model}**${budget !== null && !amount(v) ? (hi ? ' — price quote chahiye' : ' — price quote needed') : ''}\n- ${priceLine(v)}\n- Battery: ${v.battery_capacity || missing}\n- Range: ${v.electric_range || missing}\n- Charging: ${v.charging_time || (hi ? 'exact variant ka charging time confirm karna hoga' : 'confirm the exact variant’s charging time')}`;
  }
  if (!vehicles.length) answer += hi ? '\nIs brand/category ka affordable model record nahi mila; isse market mein unavailable hona prove nahi hota.' : '\nNo qualifying model is recorded for this brand/category; this does not establish market unavailability.';
  answer += hi ? '\n\nAdvertised range real-world guarantee nahi hai. Badi battery se reliability prove nahi hoti. Ye dated references hain; current price, warranty aur charger cost dealer se confirm karo.' : '\n\nAdvertised range is not guaranteed real-world range, and a bigger battery does not prove reliability. These are dated references; confirm current price, warranty and charger cost with the dealer.';
  if (budget === null && priceFocus) answer += '\nComparable prices are missing, so I cannot honestly rank the cheapest or best value.';
  answer += budget !== null ? (hi ? '\n\nTum kis city mein kharidoge?' : '\n\nWhich city will you buy in?') : (hi ? '\n\nTumhara total budget kitna hai?' : '\n\nWhat is your total budget?');
  return { answer, vehicles };
}

function adviceKnowledge(question, history, identify) {
  const explicit = identify(question);
  const state = recommendationState(question, history, identify);
  const language = matches('hinglish', question) ? 'hi' : state.language;
  let answer; let vehicles = []; let kind;
  if (matches('greeting', question.trim())) kind = 'greeting';
  else if (state.active && !/\b(why|kyun|kyu)\b/i.test(question)) {
    kind = 'recommendation';
    ({answer, vehicles} = recommendationAnswer(state));
  } else if (matches('purchase', question) && /\bev\b|electric|vehicle|scooter|car|खरीद/i.test(question)) kind = 'purchase';
  else if (!explicit.vehicles.length && !identify(question, history).vehicles.length && !matches('recommend', question)) {
    if (matches('charging', question)) kind = 'charging';
    else if (matches('battery', question)) kind = 'battery';
  }
  if (!kind) return null;
  if (!answer) answer = rules.answers[kind][language];
  const sources = [...new Set([...(rules.sources[kind] || []), ...vehicles.flatMap(v => [v.source_url,v.price_reference?.source_url]).filter(Boolean)])];
  const constraints = { scope_brands: [...new Set(state.vehicles.map(v=>v.make))], category: state.category, vehicle_subtype: state.vehicle_subtype, budget_inr: state.budget, criteria: state.criteria };
  const needsClarification = kind === 'recommendation' && vehicles.length === 0;
  return { advice_answer: answer, fast_answer: true, structured_buying: kind === 'recommendation' && state.shopping, needs_clarification: needsClarification, intent: {kind, ...constraints}, vehicles, sources, pages: [], brands: [...new Set(vehicles.map(v=>v.make.toLowerCase()))], mode: 'catalog', notice: '', context: JSON.stringify({policy:catalog.notice, constraints, vehicles, advice:answer}) };
}
module.exports = { adviceKnowledge, budgetFrom, recommendationState };

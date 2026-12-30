// A deployment routes public enquiries to one configured dealership. Manager
// requests always derive tenancy from the database-backed authenticated user.
const DEFAULT_DEALERSHIP = 'default';
const dealershipId = (user) => user?.dealershipId || DEFAULT_DEALERSHIP;
const publicDealership = () => process.env.PUBLIC_DEALERSHIP_ID || DEFAULT_DEALERSHIP;
function scope(id, filter = {}) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('Invalid dealership ID');
  // Legacy records are visible ONLY to the original dealership.
  const tenant = id === DEFAULT_DEALERSHIP
    ? { $or: [{ dealershipId: id }, { dealershipId: { $exists: false } }] }
    : { dealershipId: id };
  return { $and: [tenant, filter] };
}
module.exports = { DEFAULT_DEALERSHIP, dealershipId, publicDealership, scope };

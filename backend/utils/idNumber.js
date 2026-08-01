const getIdNumberFromEmail = (email) => {
  if (typeof email !== 'string') return null;
  const trimmed = email.trim();
  if (!trimmed) return null;
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return null;
  const localPart = trimmed.slice(0, atIndex);
  if (!localPart) return null;
  return localPart.charAt(0).toUpperCase() + localPart.slice(1);
};

module.exports = { getIdNumberFromEmail };

export const formatPlaytime = (playtime: number | null) => {
  if (playtime === null) return "No playtime data";

  const totalMinutes = Math.round(playtime);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  
  if (hours === 0) return `${minutes}m`;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
};
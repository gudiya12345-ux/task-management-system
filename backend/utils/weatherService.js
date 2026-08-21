const axios = require('axios');
module.exports = async location => {
  if (!location || !process.env.OPENWEATHER_API_KEY) return null;
  const { data } = await axios.get('https://api.openweathermap.org/data/2.5/weather', { params: { q: location, units: 'metric', appid: process.env.OPENWEATHER_API_KEY } });
  return { location: data.name, temperature: Math.round(data.main.temp), condition: data.weather?.[0]?.main, icon: data.weather?.[0]?.icon };
};

export default defineAppConfig({
  // Shown in the header and used as the base of every page title.
  serviceName: 'Календарь звонков',
  ui: {
    // Gray palette for both; main.css pins primary itself to near-black (near-white in the dark theme).
    colors: { primary: 'gray', neutral: 'gray' },
  },
})

// Links to the old one-page site's sections go to their own pages
const page = { "how-it-works": "route.html", features: "rules.html", ats: "platforms.html", quickstart: "setup.html" }[location.hash.slice(1)];
if (page) location.replace(page + location.search);

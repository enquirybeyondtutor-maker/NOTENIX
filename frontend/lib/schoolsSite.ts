// Notenix for Schools has its own address, schools.notenix.com (schools.localhost when testing).
// Same app and accounts as notenix.com, but there it looks and behaves as its own product:
// middleware.ts lets through only the school pages, and the inline script below marks the page
// before the first paint so globals.css can swap Notenix's header/footer for the schools ones.

export const SCHOOLS_SITE = "https://schools.notenix.com";

export const isSchoolsHost = (host: string | null | undefined) => !!host && /^schools\./i.test(host);

export const SCHOOLS_SITE_SCRIPT =
  "try{if(/^schools\\./i.test(location.hostname))document.documentElement.setAttribute('data-site','schools')}catch(e){}";

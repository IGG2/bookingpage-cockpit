/** Demo-modus: in-memory data, geen login. Bedoeld voor proberen en e2e-tests. */
export const isDemo = () => process.env.COCKPIT_DEMO === "1";

declare module 'geoip-country' {
  export interface LookupResult {
    country: string;
    name: string;
    native?: string;
    continent?: string;
    continent_name?: string;
  }

  const geoip: {
    lookup(ip: string | number): LookupResult | null;
  };

  export default geoip;
}

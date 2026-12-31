/** The API as the demo account, on its Lisbon trip, for scripts that add what the seed can't. */
export async function demoApi(url = process.env.API_URL ?? 'http://localhost:4000') {
  const api = url.replace(/\/$/, '');
  let token = '';
  const auth = () => (token ? { authorization: `Bearer ${token}` } : {});
  const gql = async (query, variables) => {
    const res = await fetch(`${api}/graphql`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth() },
      body: JSON.stringify({ query, variables }),
    });
    const json = await res.json();
    if (json.errors?.length) throw new Error(json.errors[0].message);
    return json.data;
  };
  /** Sends one file to a path of the API and returns its answer. */
  const upload = async (path, name, type, content) => {
    const body = new FormData();
    body.append('file', new Blob([content], { type }), name);
    const res = await fetch(`${api}${path}`, { method: 'POST', headers: auth(), body });
    if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status}`);
    return res.json();
  };
  token = (
    await gql('mutation($i: SignInInput!) { createMobileSession(input: $i) { token } }', {
      i: { email: 'demo@nislope.app', password: 'nislope-demo' },
    })
  ).createMobileSession.token;
  const { trips } = await gql('{ trips { id name } }');
  const tripId = (trips.find((t) => t.name === 'Lisbon with the crew') ?? trips[0]).id;
  return { gql, upload, tripId };
}

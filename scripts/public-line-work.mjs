// Measure public branch work without summing the same commit once per branch.
const WINDOW = 30 * 24 * 60 * 60 * 1000;

const sumStats = (commits) => [...commits.values()].reduce((all,c) => ({additions:all.additions+c.additions,deletions:all.deletions+c.deletions}), {additions:0,deletions:0});
const lines = ({additions,deletions}) => additions+deletions;

export function rankLineWork(totals) {
  return [...totals].map(([name, commits]) => ({ name, lines: lines(sumStats(commits)) }))
    .filter((r)=>r.lines > 0).sort((a,b)=>b.lines-a.lines || a.name.localeCompare(b.name))[0] ?? null;
}

export function recordCommit(commits, c, from, until) {
  if (!c || c.parents?.totalCount > 1 || c.committedDate < from || c.committedDate > until) return;
  if (!c.oid || !Number.isSafeInteger(c.additions) || !Number.isSafeInteger(c.deletions)
      || c.additions < 0 || c.deletions < 0) throw new Error('Incomplete commit statistics');
  commits.set(c.oid, {additions:c.additions,deletions:c.deletions});
}

export async function measurePublicLineWork(owner, repos, token, now = new Date()) {
  if (!token) throw new Error('GitHub authentication is unavailable');
  const until = new Date(Math.floor(+now/1000)*1000).toISOString().replace('.000Z','Z');
  const since = new Date(Math.floor(+now/1000)*1000 - WINDOW).toISOString().replace('.000Z','Z');
  async function query(document, variables) {
    for (let attempt=0; attempt<3; attempt++) {
      try {
        const response=await fetch('https://api.github.com/graphql',{method:'POST',
          headers:{authorization:`bearer ${token}`,'content-type':'application/json','user-agent':'chronosphere-build'},
          body:JSON.stringify({query:document,variables}), signal:AbortSignal.timeout(15000)});
        if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
        const result=await response.json();
        if (!result.data || result.errors?.length) throw new Error(result.errors?.[0]?.message ?? 'GitHub returned no data');
        return result.data;
      } catch (e) { if (attempt===2) throw e; await new Promise(r=>setTimeout(r,500*(2**attempt))); }
    }
  }
  const identity = await query('query($owner:String!){user(login:$owner){id}}',{owner});
  const author = identity.user?.id;
  if (!author) throw new Error('GitHub author could not be resolved');
  const targets = [];
  const totals = new Map();
  const batches = (items, size) => Array.from({length:Math.ceil(items.length/size)},(_,i)=>items.slice(i*size,(i+1)*size));
  const scannedRepos = repos.filter(r => typeof r?.name === 'string' && /^[\w.-]+$/.test(r.name) && r.name!=='.' && r.name!=='..'
    && !r.private && r.url===`https://github.com/${owner}/${r.name}`);
  const repoQuery = 'query($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){isPrivate refs(refPrefix:"refs/heads/",first:100,after:$after){nodes{target{... on Commit{id committedDate}}} pageInfo{endCursor hasNextPage}}}}';
  for (const group of batches(scannedRepos, 5)) await Promise.all(group.map(async ({name})=>{
    let after=null; const unique=new Set();
    for (;;) {
      const {repository}=await query(repoQuery,{owner,name,after});
      if (!repository || repository.isPrivate) return; // Could have changed visibility since discovery.
      const {nodes,pageInfo}=repository.refs;
      for (const {target} of nodes) if (target?.id && target.committedDate>=since) unique.add(target.id);
      if (!pageInfo.hasNextPage) break;
      if (!pageInfo.endCursor || pageInfo.endCursor===after) throw new Error('Branch pagination stalled');
      after=pageInfo.endCursor;
    }
    totals.set(name,new Map());
    for (const id of unique) targets.push({name,id,after:null});
  }));
  while (targets.length) {
    const group=targets.splice(0,4);
    const params=group.map((_,i)=>`$id${i}:ID!, $after${i}:String`).join(',');
    const fields=group.map((_,i)=>`c${i}:node(id:$id${i}){... on Commit{history(first:50,after:$after${i},since:$since,until:$until,author:{id:$author}){nodes{oid additions deletions committedDate parents(first:1){totalCount}} pageInfo{hasNextPage endCursor}}}}`).join(' ');
    const variables={since,until,author};
    group.forEach(({id,after},i)=>{variables[`id${i}`]=id;variables[`after${i}`]=after;});
    const data=await query(`query($since:GitTimestamp!,$until:GitTimestamp!,$author:ID!,${params}){${fields}}`,variables);
    group.forEach((entry,i)=>{
      const history=data[`c${i}`]?.history;
      if (!history) throw new Error('GitHub commit history disappeared during the scan');
      for (const node of history.nodes) recordCommit(totals.get(entry.name),node,since,until);
      if (history.pageInfo.hasNextPage) {
        const after=history.pageInfo.endCursor;
        if (!after || after===entry.after) throw new Error('Commit pagination stalled');
        targets.push({...entry,after});
      }
    });
  }
  return summarizeLineWork(totals);
}

export function summarizeLineWork(totals) {
  const unique = new Map();
  const linesByRepo = Object.fromEntries([...totals].map(([name, commits]) => {
    for (const [sha, lines] of commits) unique.set(sha, lines);
    return [name, lines(sumStats(commits))];
  }));
  return { winner: rankLineWork(totals), linesByRepo, total: sumStats(unique) };
}

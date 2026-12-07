import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from '../server.js';

test('full class shift, shared ranks, Power Punch, refresh and replayed requests', async t => {
  const server=createServer();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const origin='http://127.0.0.1:'+server.address().port;
  async function request(path,token,data) {
    const res=await fetch(origin+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(token||'')},body:data?JSON.stringify(data):undefined});
    return {status:res.status,body:await res.json()};
  }
  const {body:pass}=await request('/api/rooms',null,{count:30});
  const path='/api/rooms/'+pass.code;
  const players=[randomUUID(),randomUUID()];
  for(const player of players) await request(path+'/join',player,{});
  const lobby=(await request(path+'/join',players[0],{})).body;
  assert.equal(lobby.players,2);
  const getState=async(token)=> (await request(path,token)).body;
  const next=async(s)=> (await request(path+'/advance',pass.token,{index:s.index,phase:s.phase})).body;
  const practice=(await request('/api/practice')).body;
  assert.equal(practice.length,30);
  const invalidHost=await request(path+'/advance',players[0],{index:-1,phase:'lobby'});
  assert.equal(invalidHost.status,403);
  let s=await next(lobby);
  const seen=new Set();
  for(let i=0;i<30;i++){
    assert.equal(s.phase,'question');
    assert.equal(s.q.correct,undefined);
    const item=practice.find(q=>q.id===s.q.id);
    const right=s.q.choices.indexOf(item.choices[item.correct]);
    assert.ok(right>=0); seen.add(s.q.id);
    // Both players miss the last clue. Duplicate submissions keep the first pick.
    const chosen=i===29?(right+1)%3:right;
    for(const key of players){
      await request(path+'/answer',key,{index:i,choice:chosen,boost:true});
      await request(path+'/answer',key,{index:i,choice:(chosen+1)%3,boost:false});
      const me=(await getState(key)).me;
      assert.equal(me.answer.choice,chosen);assert.equal(me.answer.boost,i===0);
    }
    const revealed=await next(s);
    assert.equal(revealed.answered,2);
    assert.equal(revealed.q.correct,right);
    assert.deepEqual((await next(s)).leaders,revealed.leaders);
    assert.equal(revealed.leaders[1].place,1);
    s=await next(revealed);
  }
  assert.equal(seen.size,30);
  assert.equal(s.phase,'done');assert.equal(s.stamps,29);
  const final=(await getState(players[0])).me;
  assert.equal(final.score,3000);assert.equal(final.place,1);assert.equal(final.review.length,1);
  for(const count of [6,12]){
    const quick=(await request('/api/rooms',null,{count})).body;
    const url='/api/rooms/'+quick.code;
    await request(url+'/join',randomUUID(),{});
    let snap=(await request(url,quick.token)).body;
    const topics=new Set(), ids=new Set();
    while(snap.phase!=='done'){
      snap=(await request(url+'/advance',quick.token,{phase:snap.phase,index:snap.index})).body;
      if(snap.phase==='question'){topics.add(snap.q.group);ids.add(snap.q.id);}
    }
    assert.equal(topics.size,6);assert.equal(ids.size,count);
  }
});

s=open('index.html').read()
s=s.replace("requestAnimationFrame(frame);\n}\n</script>","requestAnimationFrame(frame);\nwindow.__dbg={setStage:(i)=>setStage(i,false),spawn:(k)=>WEAPONS.find(w=>w[0]===k)[3](),setScore:(v)=>{score=v;liveRank=rankIdx(v);},stopSpawn:()=>{spawnT=1e9},fill:()=>{gauge=gaugeCap()},skill:()=>useSkill(),hurt:()=>hurt(),elixirNow:()=>{elixirT=0.01},state:()=>({lives,maxLives,shield,gauge,runS,runP,xp,elixir:!!elixir})};\n}\n</script>")
s=s.replace("function hurt() {","function hurt() { if (window.GOD===true) return false;",1)
open('/tmp/dbg.html','w').write(s); print('__dbg' in s)

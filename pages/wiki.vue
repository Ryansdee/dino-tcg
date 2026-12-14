<script setup lang="ts">
import { WIKI, WIKI_BY_ID, WIKI_GROUPS, articleText, normalize, type WikiArticle } from '~/game/data/wiki'

const route = useRoute()
const router = useRouter()
const query = ref('')
const inspect = ref<string | null>(null)
const navOpen = ref(false)

const current = computed<WikiArticle>(() => WIKI_BY_ID[String(route.query.a ?? '')] ?? WIKI[0]!)
const index = computed(() => WIKI.findIndex(a => a.id === current.value.id))
const prev = computed(() => WIKI[index.value - 1])
const next = computed(() => WIKI[index.value + 1])

const texts = WIKI.map(a => ({ a, text: normalize(articleText(a)) }))
const results = computed(() => {
  const words = normalize(query.value).split(/\s+/).filter(w => w.length > 1)
  if (!words.length) return null
  return texts
    .filter(t => words.every(w => t.text.includes(w)))
    .map(t => {
      const title = normalize(t.a.title)
      const score = words.reduce((s, w) => s + (title.includes(w) ? 10 : 0) + t.text.split(w).length, 0)
      const raw = articleText(t.a)
      const pos = normalize(raw).indexOf(words[0]!)
      const snippet = (pos > 60 ? '… ' : '') + raw.slice(Math.max(0, pos - 60), pos + 120) + '…'
      return { a: t.a, score, snippet }
    })
    .sort((x, y) => y.score - x.score)
})

function open(id: string) {
  query.value = ''
  navOpen.value = false
  router.push({ path: '/wiki', query: { a: id } })
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}

/** **gras**, *italique* ; le texte est échappé avant mise en forme. */
function rich(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
}
function highlight(s: string) {
  let out = rich(s)
  for (const w of normalize(query.value).split(/\s+/).filter(x => x.length > 1)) {
    out = out.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>')
  }
  return out
}
</script>

<template>
  <div class="page wiki">
    <div class="page-head">
      <div>
        <div class="eyebrow">Règles et encyclopédie</div>
        <h1>Wiki</h1>
      </div>
      <label class="search">
        <GameIcon name="vision" :size="18" />
        <input v-model="query" class="field" type="search" placeholder="Rechercher : riposte, lave, embuscade…">
      </label>
    </div>

    <div class="layout">
      <button class="btn ghost small toc-toggle" @click="navOpen = !navOpen"><GameIcon name="menu" :size="16" />Sommaire</button>
      <aside class="toc stone" :class="{ open: navOpen }">
        <div v-for="g in WIKI_GROUPS" :key="g.id" class="grp">
          <div class="eyebrow">{{ g.label }}</div>
          <button v-for="a in WIKI.filter(x => x.group === g.id)" :key="a.id" class="lnk" :class="{ on: !results && a.id === current.id }" @click="open(a.id)">
            <GameIcon :name="a.icon" :size="15" /><span>{{ a.title }}</span>
          </button>
        </div>
      </aside>

      <main class="article">
        <template v-if="results">
          <div class="eyebrow">{{ results.length }} résultat{{ results.length > 1 ? 's' : '' }}</div>
          <div v-if="!results.length" class="muted empty">Aucun article ne correspond. Essaie un autre mot.</div>
          <button v-for="r in results" :key="r.a.id" class="result stone" @click="open(r.a.id)">
            <GameIcon :name="r.a.icon" :size="22" />
            <div><b>{{ r.a.title }}</b><p v-html="highlight(r.snippet)" /></div>
          </button>
        </template>

        <article v-else :key="current.id" class="stone body">
          <header>
            <GameIcon :name="current.icon" :size="34" />
            <div>
              <div class="eyebrow">{{ WIKI_GROUPS.find(g => g.id === current.group)?.label }}</div>
              <h2>{{ current.title }}</h2>
              <p class="lead">{{ current.summary }}</p>
            </div>
          </header>

          <template v-for="(b, i) in current.blocks" :key="i">
            <p v-if="'p' in b" v-html="rich(b.p)" />
            <h3 v-else-if="'h' in b">{{ b.h }}</h3>
            <ul v-else-if="'ul' in b"><li v-for="(x, j) in b.ul" :key="j" v-html="rich(x)" /></ul>
            <ol v-else-if="'ol' in b"><li v-for="(x, j) in b.ol" :key="j" v-html="rich(x)" /></ol>
            <div v-else-if="'tip' in b" class="tip"><GameIcon name="star" :size="16" /><span v-html="rich(b.tip)" /></div>
            <div v-else-if="'formula' in b" class="formula">{{ b.formula }}</div>
            <div v-else-if="'table' in b" class="tbl">
              <table>
                <thead><tr><th v-for="h in b.table.head" :key="h">{{ h }}</th></tr></thead>
                <tbody><tr v-for="(r, j) in b.table.rows" :key="j"><td v-for="(c, k) in r" :key="k" :data-label="b.table.head[k]" v-html="rich(c)" /></tr></tbody>
              </table>
            </div>
            <div v-else-if="'cards' in b" class="cards">
              <button v-for="id in b.cards" :key="id" class="cardbtn" title="Inspecter" @click="inspect = id"><GameCard :card-id="id" /></button>
            </div>
            <div v-else-if="'see' in b" class="see">
              <span>Voir aussi</span>
              <button v-for="id in b.see.filter(x => WIKI_BY_ID[x])" :key="id" class="chip" @click="open(id)">{{ WIKI_BY_ID[id]!.title }}</button>
            </div>
          </template>
        </article>

        <nav v-if="!results" class="pager">
          <button v-if="prev" class="btn ghost small" @click="open(prev.id)"><GameIcon name="left" :size="15" />{{ prev.title }}</button>
          <span />
          <button v-if="next" class="btn ghost small" @click="open(next.id)">{{ next.title }}<GameIcon name="right" :size="15" /></button>
        </nav>
      </main>
    </div>

    <CardInspectModal :card-id="inspect" @close="inspect = null" />
  </div>
</template>

<style scoped>
.search { display: flex; align-items: center; gap: 10px; color: var(--gold); width: min(420px, 100%) }
.search input { flex: 1 }
.layout { display: grid; grid-template-columns: 250px 1fr; gap: 20px; align-items: start }
.toc { position: sticky; top: 76px; padding: 16px 12px; display: flex; flex-direction: column; gap: 16px; max-height: calc(100vh - 96px); overflow-y: auto }
.grp { display: flex; flex-direction: column; gap: 2px }
.grp .eyebrow { padding: 0 8px 6px; font-size: 10px }
.lnk { display: flex; align-items: center; gap: 9px; padding: 7px 8px; background: none; border: 0; border-left: 2px solid transparent; text-align: left; color: #c9cdbf; font-size: 13.5px; cursor: pointer }
.lnk:hover { color: var(--ivory); background: #ffffff08 }
.lnk.on { color: var(--gold); border-left-color: var(--gold); background: #D8A84E12 }
.lnk :deep(svg) { flex: none; opacity: .8 }
.toc-toggle { display: none }

.article { min-width: 0; display: flex; flex-direction: column; gap: 10px }
.body { padding: clamp(18px, 3vw, 34px) }
.body header { display: flex; gap: 16px; align-items: flex-start; color: var(--gold); padding-bottom: 18px; margin-bottom: 8px; border-bottom: 1px solid var(--line) }
.body h2 { font-size: clamp(34px, 4.5vw, 52px); color: var(--ivory); line-height: 1 }
.lead { margin: 6px 0 0; color: var(--muted); font-size: 14px }
.body h3 { font: 700 22px 'Barlow Condensed'; letter-spacing: .05em; text-transform: uppercase; color: var(--gold); margin: 26px 0 8px }
.body p, .body li { font-size: 15px; line-height: 1.65; color: #d4d6cb; max-width: 78ch }
.body p { margin: 10px 0 }
.body ul, .body ol { margin: 8px 0; padding-left: 22px; display: flex; flex-direction: column; gap: 4px }
.body li::marker { color: var(--gold) }
.body :deep(b) { color: var(--ivory) }
.body :deep(em) { color: #e7cf96 }
.tip { display: flex; gap: 10px; align-items: flex-start; margin: 16px 0; padding: 12px 14px; background: #38B98214; border-left: 3px solid #38B982; color: #cfe9da; font-size: 14px; line-height: 1.55 }
.tip :deep(svg) { color: #38B982; flex: none; margin-top: 2px }
.formula { margin: 14px 0; padding: 14px 16px; background: #0009; border: 1px solid var(--line-strong); font: 600 15px/1.5 ui-monospace, Consolas, monospace; color: #f0cd7d; overflow-x: auto }
.tbl { overflow-x: auto; margin: 12px 0 }
table { width: 100%; border-collapse: collapse; font-size: 13.5px }
th { text-align: left; font: 700 10.5px 'DM Sans'; letter-spacing: .14em; text-transform: uppercase; color: var(--gold); padding: 9px 10px; border-bottom: 1px solid var(--line-strong); white-space: nowrap }
td { padding: 9px 10px; border-bottom: 1px solid var(--line); color: #c9cdbf; vertical-align: top; line-height: 1.5 }
tbody tr:hover td { background: #ffffff05 }
td:first-child { color: var(--ivory); font-weight: 600 }
.cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin: 6px 0 14px }
.cardbtn { background: none; border: 0; padding: 0; cursor: zoom-in; transition: transform .2s }
.cardbtn:hover { transform: translateY(-6px) }
.see { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 26px; padding-top: 16px; border-top: 1px solid var(--line); font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: .12em }
.see .chip { cursor: pointer; text-transform: none; letter-spacing: 0 }
.pager { display: flex; justify-content: space-between; gap: 10px }
.result { display: flex; gap: 14px; align-items: flex-start; padding: 14px 16px; text-align: left; border: 0; color: var(--gold); cursor: pointer }
.result b { font: 700 19px 'Barlow Condensed'; letter-spacing: .05em; text-transform: uppercase; color: var(--ivory) }
.result p { margin: 4px 0 0; font-size: 13px; color: #b9bdb1; line-height: 1.5 }
.result :deep(mark) { background: #D8A84E44; color: var(--ivory); padding: 0 2px }
.result:hover { box-shadow: inset 3px 0 0 var(--gold), 0 14px 34px #0009 }
.empty { padding: 20px 0 }

@media (max-width: 860px) {
  .layout { grid-template-columns: 1fr }
  .toc-toggle { display: inline-flex; justify-self: start }
  .toc { display: none; position: static; max-height: none }
  .toc.open { display: flex }
  .cards { grid-template-columns: repeat(3, 1fr) }
  .tbl table, .tbl tbody, .tbl tr, .tbl td { display: block; width: 100% }
  .tbl thead { display: none }
  .tbl tr { padding: 10px 0; border-bottom: 1px solid var(--line-strong) }
  .tbl td { display: grid; grid-template-columns: 38% 1fr; gap: 10px; padding: 4px 2px; border: 0 }
  .tbl td::before { content: attr(data-label); font: 700 10px 'DM Sans'; letter-spacing: .12em; text-transform: uppercase; color: var(--gold); padding-top: 3px }
  .tbl td:first-child { font: 700 17px 'Barlow Condensed'; letter-spacing: .05em; text-transform: uppercase }
}
</style>

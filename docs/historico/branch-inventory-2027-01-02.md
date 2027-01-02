# Inventário histórico de branches — 02/01/2027

Regras lidas em: f4ee93d89cd82d6c3984a910232309db342d3c81

Foto tirada antes da criação da branch deste PR, consultando o GitHub. Base de comparação: `main` no SHA acima. As contagens existiam no momento da captura; revalidar antes de agir. O status refere-se à ancestralidade Git, não à equivalência de funcionalidades ou conteúdo.

- 1 main protegida — linha canônica.
- 10 backups protegidos — não tocar.
- 38 branches ancestrais (ahead=0, behind>0) — fora do fluxo ativo, histórico preservado; candidatas a arquivamento físico somente com aprovação e revalidação.
- 11 branches divergentes — preservar; oito heads de PRs 12, 14, 36, 41, 48–51 e três sem PR aberto. Não mesclar automaticamente.
- 1 branch à frente — PR 57, teste isolado; não é código operacional aprovado.

| Branch | SHA exato | Estado | Ahead | Behind | PR aberto |
| --- | --- | --- | ---: | ---: | --- |
| `backup/v0.33.0` | `29795c50b0e365894b773e61f3fce625094181eb` | Backup protegido | — | — | — |
| `backup/v0.33.1` | `00bbfb51a4577b90db958b46c878754eb92785ca` | Backup protegido | — | — | — |
| `backup/v0.38.1` | `8506d165e94864eb262ee12a251c8b6df8c553ea` | Backup protegido | — | — | — |
| `backup/v0.47.0-before-neural-20261226` | `047d5d64fc792796d5d7ea860dc1a929f2539524` | Backup protegido | — | — | — |
| `backup/v0.48.1` | `657415478a9c73e719408421069d2c4c54284270` | Backup protegido | — | — | — |
| `backup/v0.49.1-before-briefing-20261226` | `6318be5b9fce146d6fe90c69fa87658ea33ea749` | Backup protegido | — | — | — |
| `backup/v0.49.2` | `241db5f069facd16aac678ac9af94c7487dda4fd` | Backup protegido | — | — | — |
| `backup/v0.49.3-before-atlas-20261226` | `53c22ffbaf1ee5f6b0cb39e5d2de26c5fc898d53` | Backup protegido | — | — | — |
| `backup/v0.49.5-before-briefing-20261226` | `2e00d074a260d263a56dd6e3524fa1d95e527b04` | Backup protegido | — | — | — |
| `backup/v0.50.0` | `64a50ecce535e4f08f7f8811aa66b2750c76ed3e` | Backup protegido | — | — | — |
| `chatgpt/briefing-refinement` | `de420b3253dac244966e7d5319549030a4fa04bf` | Histórica / ancestral | 0 | 131 | — |
| `chatgpt/briefing-signal-refinement` | `4fce4fcbc88df05c836e0070c7e0e82c837d4bff` | Histórica / ancestral | 0 | 116 | — |
| `chatgpt/cinematic-design-v048` | `d97a64bd340c0b817ba9275fd7203f423e88f7cf` | Histórica / ancestral | 0 | 170 | — |
| `chatgpt/cinematic-lock-in` | `b307382a0291186ba1bd5020dc84895bb404b706` | Divergente / preservar | 1 | 211 | #14 |
| `chatgpt/cortex-sentinel-design` | `8d5a6305d839a3dc5eedcfc060eb742c1134b318` | Divergente / preservar | 13 | 166 | — |
| `chatgpt/cortex-sentinel-integration` | `95cb98939eef73d1c16d40c4803366a3f9ef41e0` | Histórica / ancestral | 0 | 125 | — |
| `chatgpt/cortex-ui-v0.50.0` | `bcfe8e28afeb9bb0ee54b6c4587d0518df7319b0` | Histórica / ancestral | 0 | 112 | — |
| `chatgpt/development-studio-roadmap` | `f93e901e024f901d1ae18f16204c15b2e3064d0f` | Divergente / preservar | 1 | 90 | #41 |
| `chatgpt/executive-intelligence-roadmap` | `864c232da2e9e882f87a96a0088eac0feade82f9` | Divergente / preservar | 1 | 110 | #36 |
| `chatgpt/review-v041-v039` | `a8a8646c8d26840d4ce4c19ec20772d349cdc24b` | Divergente / preservar | 2 | 211 | #12 |
| `chatgpt/v0.38.2-security-stability` | `a8044ae1ebc76ddd2828806c525afd34fbf794e1` | Histórica / ancestral | 0 | 224 | — |
| `claude/clever-mendel-eezxsm` | `b1c51e1fc78e1c503aa04e29665091aaf575a33a` | Histórica / ancestral | 0 | 13 | — |
| `claude/clever-mendel-eezxsm-cb6ool` | `66fecb0f7b12577ccd1e39ea930ba55f6f99d4ad` | Histórica / ancestral | 0 | 18 | — |
| `claude/cortex-foundation` | `e87d85ce8ca8668940f5f7995f4b8de1a049b4b9` | Histórica / ancestral | 0 | 141 | — |
| `claude/project-thread-2c1qlv` | `dd3ad05b2d5ef8e9033a29ef86c33543ea877f89` | Divergente / preservar | 4 | 232 | — |
| `claude/project-thread-2re3tv` | `5016c49ff01deb5b85a1ee7fc4d8dd688e46a241` | Histórica / ancestral | 0 | 55 | — |
| `claude/project-thread-3mhtht` | `a765511d713251efc8ad0233cdd7dd7f44d79dae` | Histórica / ancestral | 0 | 212 | — |
| `claude/project-thread-6igcqg` | `91b788e54f9a7a109c51b4473aeaa7b6acd55200` | Histórica / ancestral | 0 | 123 | — |
| `claude/project-thread-8jro6t` | `78fd20d99d04608f8c978220838c868d731d1515` | Histórica / ancestral | 0 | 67 | — |
| `claude/project-thread-8s0d5u` | `01966f14bbc4b2445120ebb572226388c8d0d6ab` | Histórica / ancestral | 0 | 96 | — |
| `claude/project-thread-aws5vx` | `3318704c86c47f43bf29c22608d757f89333604f` | Histórica / ancestral | 0 | 238 | — |
| `claude/project-thread-bvb1gm` | `5ad69342fdf46c4158fa1b247359ce17c903f34b` | Histórica / ancestral | 0 | 195 | — |
| `claude/project-thread-djvgmf` | `2700d3a48135e98b65d835da59d0ec5989daea23` | Divergente / preservar | 41 | 42 | #51 |
| `claude/project-thread-gex5c8` | `68c76f9a6034c580fcec7604238fcf87a344e0e1` | Histórica / ancestral | 0 | 43 | — |
| `claude/project-thread-gnovnd` | `39b5256b9c8d6e6b8de546ddae5b4a0b3809a353` | Divergente / preservar | 9 | 42 | #48 |
| `claude/project-thread-go8i5w` | `1f2d59d29bc01780da4f76005aaf239d50008d3c` | Histórica / ancestral | 0 | 233 | — |
| `claude/project-thread-h87idn` | `1c12411b3dd8ac78d2f4a9163242aee492984559` | Histórica / ancestral | 0 | 222 | — |
| `claude/project-thread-jst5dm` | `1118c89fe06917ff2211a4bd6ba87d7df6d5e9d2` | Histórica / ancestral | 0 | 73 | — |
| `claude/project-thread-mys1mc` | `cc79eb25b54a748cddd8051348f840796f73f012` | Histórica / ancestral | 0 | 184 | — |
| `claude/project-thread-nnxg8r` | `ee0e10fb7a1f07e9208728f7cbcd1c1b85d72ea4` | Histórica / ancestral | 0 | 240 | — |
| `claude/project-thread-pa9kbj` | `f845aec727c0bab8e28e1ffaef6c410ff7354b8a` | Histórica / ancestral | 0 | 167 | — |
| `claude/project-thread-pl7s8f` | `7b262b5ac835e52ce6de0bb6f5e3865c86cf69bd` | Histórica / ancestral | 0 | 192 | — |
| `claude/project-thread-q46nbw` | `722dd7b488315b953a28ecf9383ef1260b79a0f8` | Histórica / ancestral | 0 | 85 | — |
| `claude/project-thread-r7xqfd` | `437a62fbd686e3534238a421f5157fabb752898a` | Histórica / ancestral | 0 | 220 | — |
| `claude/project-thread-up7l03` | `ac245d0112e6cae7617847ee0f7788b122ad2a3d` | Histórica / ancestral | 0 | 175 | — |
| `claude/project-thread-ve8brg` | `e788030391e8cfa686930622f09c33160130cb1b` | Histórica / ancestral | 0 | 207 | — |
| `claude/project-thread-vex4h0` | `0641cf4c6a0ca5967b3ad60b9953bb2e3abf12ac` | Divergente / preservar | 21 | 42 | #49 |
| `claude/project-thread-vywkjm` | `c42fd6af1d478bb6b5ed79af5e1631dcd4fbd5c4` | Histórica / ancestral | 0 | 91 | — |
| `claude/project-thread-y8wbax` | `d3185c55f423871783294c97ed1b1f18df002a4f` | Histórica / ancestral | 0 | 203 | — |
| `claude/test-app-instavel` | `aa95a5b5c59f6f2c0e046f67ee960e294167c5b0` | Teste isolado | 5 | 0 | #57 |
| `claude/tetos-aviso-nao-salvo` | `71173b329d05382f930e26ee93522f26180d6fa9` | Histórica / ancestral | 0 | 6 | — |
| `claude/tetos-com-memoria-desligada` | `1a6f86dea6a46184ac8b6c900fa1c4facf6532f4` | Histórica / ancestral | 0 | 1 | — |
| `claude/v0.33.1-fixes` | `8dac77a93c4c0d17ec89e14487f7753d09953143` | Histórica / ancestral | 0 | 242 | — |
| `claude/v0.51.1-executive-review-ui` | `7ba9a27825b62976465bd826711bfd20f2d2b8be` | Histórica / ancestral | 0 | 80 | — |
| `claude/voz-interrupcao` | `5335cfb7f4c1b37e90ac57e7d5e846224e497d19` | Divergente / preservar | 34 | 42 | #50 |
| `cursor/clean-publication-9fba` | `516a86ecdf9b9e38bb0f47c1035306101cef2adc` | Histórica / ancestral | 0 | 9 | — |
| `ensaio/ci` | `dba1b4e7252c2ccd68b44b0f2b4d8b7e8e13f31f` | Divergente / preservar | 5 | 59 | — |
| `fix/operational-readiness` | `83983e679a7ca035732987e5a59202600e2233f9` | Histórica / ancestral | 0 | 22 | — |
| `jarvis-v0.27-core-stability` | `ada9ba0361f23e19d8a655f4f6c3dd91eb53d118` | Histórica / ancestral | 0 | 248 | — |
| `jarvis-v0.30-agent-core-update` | `daf4154c3c545e21f5ba701aa684174a3483c8ea` | Histórica / ancestral | 0 | 252 | — |
| `main` | `f4ee93d89cd82d6c3984a910232309db342d3c81` | Canônica | — | — | — |

### As três divergentes sem PR

- `ensaio/ci`: 5 commits que quebram testes e jobs de propósito, para provar a CI. **Nunca integrar.**
- `chatgpt/cortex-sentinel-design`: a pasta `design/cortex-sentinel` é idêntica à da `main` em `f4ee93d`. Os demais arquivos não foram comparados.
- `claude/project-thread-2c1qlv`: trabalho das v0.38.0 e v0.38.1. A `main` tem essas versões; a equivalência do conteúdo não foi conferida.

Nenhum ref eliminado, renomeado ou atualizado pelo inventário, nenhuma proteção modificada, nenhum PR antigo fechado. A nova branch de documentação do PR 58 não estava na fotografia; ela é trabalho isolado, não um candidato operacional.

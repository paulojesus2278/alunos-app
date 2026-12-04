// COLE ESTE CÓDIGO em: Wix > Dev Mode > Backend > http-functions.js
// (crie o arquivo se não existir). Depois publique o site.
import { response } from 'wix-http-functions';
import wixData from 'wix-data';
import { getSecret } from 'wix-secrets-backend';

const ORIGEM = 'https://paulojesus2278.github.io';
const O = { suppressAuth: true };
const H = {
  'Access-Control-Allow-Origin': ORIGEM,
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const R = (status, obj) => response({ status, headers: H, body: JSON.stringify(obj) });
const TEORIA = 'Teoria Musical';
const CAMPOS_TEXTO = ['planoAula', 'estudosdaSemana'];

export function options_api() { return R(200, {}); }

export async function post_api(request) {
  try {
    const b = JSON.parse(await request.body.text());
    if (!b.token || b.token !== (await getSecret('APP_TOKEN'))) return R(403, { erro: 'Token inválido' });
    const f = acoes[b.action];
    if (!f) return R(400, { erro: 'Ação desconhecida' });
    return R(200, await f(b));
  } catch (e) {
    return R(500, { erro: String(e.message || e) });
  }
}

async function achar(idAluno) {
  const r = await wixData.query('Alunos').eq('idAluno', Number(idAluno)).limit(1).find(O);
  if (!r.items.length) throw new Error('Aluno não encontrado');
  return r.items[0];
}

// mesma regra do programa do PC (só 0% se nenhum, só 100% se todos)
function pct(total, feitos) {
  if (total <= 0) return 0;
  let p = Math.floor((feitos * 200 + total) / (2 * total));
  if (feitos > 0) p = Math.max(p, 1);
  if (feitos < total) p = Math.min(p, 99);
  return p;
}

const acoes = {
  async listar() {
    const r = await wixData.query('Alunos').gt('idAluno', 0).ascending('nome').limit(1000).find(O);
    return { alunos: r.items.map(a => ({ id: a.idAluno, nome: a.nome })) };
  },

  async aluno(b) {
    const a = await achar(b.idAluno);
    const id = Number(b.idAluno);
    const pr = await wixData.query('Presencas').eq('idAluno', id).limit(1000).find(O);
    const ob = await wixData.query('ObjetivosAluno').eq('idAluno', id).ascending('ordem').limit(1000).find(O);
    return {
      aluno: {
        id, nome: a.nome, diaAula: a.diaAula || '', horaAula: a.horaAula || '',
        dataIngresso: a.dataIngresso || '', planoAula: a.planoAula || '', estudos: a.estudosdaSemana || ''
      },
      presencas: pr.items.map(p => ({ data: p.data, status: p.status })),
      objetivos: ob.items.map(o => ({ id: o._id, desc: o.descrio, tipo: o.nome, ok: !!o.concluido }))
    };
  },

  async presenca(b) {
    const a = await achar(b.idAluno);
    const id = `${Number(b.idAluno)}_${b.data}`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.data)) throw new Error('Data inválida');
    if (b.status === 'P' || b.status === 'F') {
      await wixData.save('Presencas', { _id: id, idAluno: Number(b.idAluno), data: b.data, status: b.status }, O);
    } else {
      await wixData.remove('Presencas', id, O).catch(() => {});
    }
    a.alteradoCelular = true;
    await wixData.update('Alunos', a, O);
    return { ok: true };
  },

  async texto(b) {
    if (!CAMPOS_TEXTO.includes(b.campo)) throw new Error('Campo inválido');
    const a = await achar(b.idAluno);
    a[b.campo] = b.html || '';
    a.alteradoCelular = true;
    await wixData.update('Alunos', a, O);
    return { ok: true };
  },

  async objetivo(b) {
    const idAluno = Number(b.idAluno);
    const row = await wixData.get('ObjetivosAluno', b.id, O);
    if (!row || row.idAluno !== idAluno) throw new Error('Objetivo não encontrado');
    row.concluido = !!b.concluido;
    await wixData.update('ObjetivosAluno', row, O);

    const todos = (await wixData.query('ObjetivosAluno').eq('idAluno', idAluno).limit(1000).find(O)).items;
    const feitos = todos.filter(o => o.concluido).length;
    const teoria = todos.filter(o => o.nome === TEORIA);
    const tFeitos = teoria.filter(o => o.concluido).length;

    const a = await achar(idAluno);
    a.progressoObjetivoGeral = pct(todos.length, feitos);
    a.objetivosConcluidos = `${feitos} no Total`;
    a.teoriaTexto = `${tFeitos} de ${teoria.length} apren..`;
    a.teoriaPorcentagem = `${pct(teoria.length, tFeitos)}%`;
    a.alteradoCelular = true;
    await wixData.update('Alunos', a, O);
    return { ok: true };
  }
};

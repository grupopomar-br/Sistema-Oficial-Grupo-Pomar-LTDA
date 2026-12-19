# Metas 2027 e sessão contínua

## Planejamento do proprietário

A página **Metas** começa em 2027 e permite escolher outros anos a partir dele. Nenhum objetivo pessoal é criado automaticamente. Defina sua direção, uma referência bíblica e oração; depois crie metas por áreas livres. A fé não é avaliada por uma pontuação.

- **Meta quantitativa:** informe unidade, valor inicial e alvo (inclusive quando o objetivo for reduzir um número). Cada avanço registra o total medido, data e observação. O valor mais recente pela data determina o progresso; no mesmo dia prevalece o último registro. O percentual vai de 0 a 100%.
- **Meta por etapas:** marque os marcos concluídos. O avanço corresponde à proporção de etapas concluídas, com o mesmo peso para cada etapa.
- **Execução:** escolha prazo, prioridade, propósito e próximo passo. A lista de foco prioriza compromissos vencidos ou próximos, prioridade e data; não é uma previsão automática de sucesso.
- **Revisões:** uma por semana do ano escolhido, com gratidão, reflexão, prioridade, referência bíblica e oração. É possível preparar as metas em dezembro do ano anterior, registrar avanço nessa data e concluir metas em atraso usando a data real.
- Pause ou arquive uma meta sem perder histórico. Use o filtro para encontrá-la novamente.
- O botão de exportação baixa exclusivamente o plano anual selecionado como JSON. A importação exige confirmação de substituição, validação e revisão compatível; não adiciona metas silenciosamente à cópia atual.

O plano é carregado apenas na respectiva seção, em tabela privada com RLS forçado e RPCs restritas ao proprietário autenticado e à sessão autorizada. A API valida o documento, e o banco protege proprietário, versão, estrutura básica e limite de tamanho. Não há conteúdo nos links de checkout e de mídias VIP ou no snapshot/backup operacional. O arquivo exportado não é criptografado: mantenha-o em um aparelho protegido. Os administradores autorizados do próprio banco ainda têm acesso aos dados. Limites: 120 metas e 54 revisões por ano, 30 marcos e 200 medições por meta e até 512 KiB por documento (vale o primeiro limite atingido).

## Sessão contínua

Por escolha do proprietário, a Central aceita e-mail e senha e não encerra automaticamente a sessão por ficar sem uso ou atingir oito horas. O Auth continua validando a sessão e renovando tokens; se a sessão for revogada, o provedor tiver prazo próprio, os cookies forem removidos ou a senha for alterada, pode ser necessário entrar novamente. As operações de emissão de checkout e conciliação que exigem MFA recente continuam protegidas; a troca de senha pela Central também exige confirmação recente. Não remova o fator já cadastrado.

A redução de proteção no acesso e a permanência da sessão aumentam o risco em caso de roubo de senha ou aparelho desbloqueado. Recomendação: senha única e forte, proteção por biometria/PIN no aparelho, MFA no e-mail e contas administrativas, e saída manual em dispositivos compartilhados.

## Homologação antes da produção

1. Confira que as migrações anteriores da Central estão instaladas no ambiente correto. Não use um outro banco do sistema sem conferir a referência do projeto. Teste preferencialmente com ambiente Supabase separado e dados fictícios.
2. Aplique na ordem os arquivos SQL inteiros:
   - `supabase/migrations/20261218212208_metas_anuais_privadas.sql`
   - `supabase/migrations/20261218212210_sessao_continua_proprietario.sql`
3. Publique o código correspondente **no ambiente de homologação**. A aplicação anterior continua impondo o autenticador na entrada e a janela de inatividade no navegador.
4. No SQL Editor, verifique somente a instalação:

   ```sql
   select
     to_regclass('pomar_private.annual_plans') is not null as metas_instaladas,
     to_regprocedure('public.pomar_annual_plan(integer)') is not null as leitura_instalada,
     to_regprocedure('public.pomar_save_annual_plan(integer,integer,uuid,jsonb)') is not null as gravacao_instalada,
     to_regprocedure('public.pomar_touch_session_v3()') is not null as sessao_continua_instalada;
   ```

5. Entre com e-mail e senha sem fornecer o código. Crie uma meta fictícia, registre avanço, recarregue e confira valores e revisão semanal. Teste em dois dispositivos a proteção contra sobrescrita de dados em caso de edições concorrentes.
6. Confira a permanência após fechar/reabrir o navegador. No Auth, confira se o provedor tem duração máxima ou inatividade configurada. Esses limites não são alterados pelo SQL da Central.
7. Confirme que checkout/conciliação protegidos pedem código quando necessário, que a conta não proprietária não lê metas e que Sair encerra o acesso.
8. Teste no iPhone real: navegação, escrita nos campos, datas, menus, gravação, recarga e ausência de rolagem horizontal. Depois de aprovado, repita a implantação coordenada no projeto de produção.

## Reversão

Exporte uma cópia protegida dos planos previamente. Para restaurar a política de autenticação anterior, aplique manualmente `supabase/rollback/sessao_continua.sql` e restaure o deployment correspondente à versão anterior. O SQL restaura as funções que impõem MFA na entrada e limites anteriores de sessão; sem esse passo, reverter apenas o código não restaura a política SQL. Não há exclusão dos planos. A nova versão também reconhece a política antiga se a função v3 deixar de existir.

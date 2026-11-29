# Plano — Relação Anual e retirada de Relatórios

## Objetivo e referências

Substituir a funcionalidade de Relatórios, não utilizada, por uma consulta anual
em tabela: linhas de categorias de receitas e despesas utilizadas no ano,
colunas de janeiro a dezembro, subtotal de cada seção e resultado mensal
(receitas menos despesas). O ano pode ser alterado. Uma categoria usada em
apenas parte do ano permanece na tabela com zero nos outros meses; categorias
sem movimento naquele ano não aparecem.

Referências: esboço fornecido para a Relação Anual; `README.md` (“Contas a
pagar”, regras de faturas e “Resumo mensal”); `PLANO_V1.md`, §§4, 5 e 7.

## Decisão confirmada na revisão

- **Um valor consolidado por categoria e mês**: somar receitas e despesas
  realizadas e previstas, além das contas a pagar pendentes. O resultado é
  projetado. A tabela não identifica se cada parcela da soma é prevista ou
  realizada, nem se veio de lançamento, conta a pagar ou cartão.
- Essa escolha acompanha `projectedResult` e `categoryTotals` do resumo mensal,
  sem converter pagamento de fatura ou de conta a pagar em nova despesa. A
  reconciliação com o resumo mensal deve respeitar a composição confirmada.
- **Estornos do cartão seguem a regra atual:** parcela estornada de fatura
  fechada permanece como despesa bruta da categoria; créditos de estorno não
  são rateados nem abatidos das células ou subtotais. Portanto, a Relação
  Anual não representa o líquido cobrado ou pago na fatura.

## Entrega autorizada e implementada

1. Dependências mapeadas dos dois endpoints `/api/reports/monthly` e
   `/api/reports/entity-period`, página `/relatorios`, gráfico, chamadas, estado
   e testes próprios. Componentes exclusivos removidos e testes/documentação
   ajustados; `/api/monthly-summary`, `categoryTotals`, regras financeiras e
   dados existentes preservados. A remoção dos endpoints altera a API pública.
2. Consulta anual autenticada criada, agregada por categoria e mês, reaproveitando
   os mesmos critérios de inclusão e mês de referência do resumo mensal
   (lançamentos, obrigações pelo vencimento e parcelas pelo mês da fatura).
   Uma agregação anual evita 12 consultas completas do resumo e reconcilia os
   mesmos valores. Nenhuma migration nem exclusão de dados foi necessária.
3. `/relacao-anual` criada com navegação por ano, doze colunas, seções de receitas
   e despesas, subtotais e resultado. Há estados de carregamento, erro e ano
   vazio; a tabela permite rolagem horizontal e mantém a coluna de categorias.
4. Testes de integração validados (inclusive usuário alheio, meses vazios,
   categorias inativas utilizadas, ano anterior/seguinte e parcela estornada
   de fatura fechada sem abatimento dos créditos), testes de interface, build
   e regressão da home, Lançamentos, Faturas e Contas a pagar. Somas por mês
   conferidas com o resumo existente. A conferência visual em navegador foi
   feita na largura desktop com API simulada; a inspeção visual em viewport
   estreita e o fluxo navegador com backend real não foram realizados.

## Lacunas e riscos

- **Verificar ao implantar, se houver integrações externas:** consumidores de
  `/api/reports/*` deixam de funcionar. Nenhum consumidor externo foi verificado
  nesta tarefa; o pedido foi de retirada completa do módulo.
- A especificação já define os doze meses, zeros e omissão de categorias sem
  movimento. A solução visual exata para telas estreitas pode ser avaliada
  durante a implementação, sem alterar o contrato financeiro.

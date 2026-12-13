package project.smartfinance.infrastructure.persistence;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import project.smartfinance.application.summary.AnnualOverviewReader;
import project.smartfinance.domain.category.Category.Kind;
import project.smartfinance.domain.summary.AnnualCategoryItem;
import project.smartfinance.domain.summary.AnnualCategoryRow;

@Repository
class JdbcAnnualOverviewReader implements AnnualOverviewReader {
    private final JdbcTemplate jdbc;

    JdbcAnnualOverviewReader(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<AnnualCategoryRow> read(int ownerUserId, LocalDate from, LocalDate until) {
        var values = jdbc.query("""
                WITH movimentos AS (
                    SELECT l.mes_referencia AS mes, l.categoria_id, l.valor
                    FROM lancamento_financeiro l
                    WHERE l.owner_user_id = ? AND l.mes_referencia >= ?
                        AND l.mes_referencia < ?
                        AND l.status IN ('PREVISTO', 'EFETIVADO')
                    UNION ALL
                    SELECT f.mes_referencia, purchase.categoria_id, p.valor
                    FROM parcela_cartao p
                    JOIN compra_cartao purchase ON purchase.id = p.compra_cartao_id
                        AND purchase.owner_user_id = p.owner_user_id
                    JOIN fatura_cartao f ON f.id = p.fatura_cartao_id
                        AND f.owner_user_id = p.owner_user_id
                    WHERE p.owner_user_id = ? AND f.mes_referencia >= ?
                        AND f.mes_referencia < ?
                        AND ((f.status IN ('FECHADA', 'ATRASADA', 'PAGA')
                                AND p.status IN ('ATIVA', 'ESTORNADA'))
                            OR (f.status IN ('PROJETADA', 'ABERTA')
                                AND p.status = 'ATIVA'))
                    UNION ALL
                    SELECT date_trunc('month', COALESCE(p.pago_em, o.data_vencimento))::date,
                        o.categoria_id, o.valor
                    FROM conta_pagar o
                    LEFT JOIN pagamento_conta_pagar p ON p.conta_pagar_id = o.id
                        AND p.owner_user_id = o.owner_user_id AND p.estornado_em IS NULL
                    WHERE o.owner_user_id = ? AND o.cancelada_em IS NULL
                        AND COALESCE(p.pago_em, o.data_vencimento) >= ?
                        AND COALESCE(p.pago_em, o.data_vencimento) < ?
                )
                SELECT m.categoria_id, cat.nome, cat.natureza, m.mes, SUM(m.valor)
                FROM movimentos m
                JOIN categoria cat ON cat.id = m.categoria_id AND cat.owner_user_id = ?
                GROUP BY m.categoria_id, cat.nome, cat.natureza, m.mes
                ORDER BY cat.natureza DESC, cat.nome, m.categoria_id, m.mes
                """, (rs, row) -> new Cell(rs.getInt(1), rs.getString(2),
                Kind.valueOf(rs.getString(3)), rs.getDate(4).toLocalDate(),
                rs.getBigDecimal(5)), ownerUserId, from, until,
                ownerUserId, from, until, ownerUserId, from, until, ownerUserId);
        var groups = new LinkedHashMap<Integer, AnnualCategoryRow>();
        for (var cell : values) {
            var group = groups.computeIfAbsent(cell.categoryId(), id ->
                    new AnnualCategoryRow(id, cell.categoryName(), cell.kind(),
                            new ArrayList<>(Collections.nCopies(12, BigDecimal.ZERO))));
            group.months().set(cell.month().getMonthValue() - 1, cell.value());
        }
        return groups.values().stream()
                .map(group -> new AnnualCategoryRow(group.categoryId(),
                        group.categoryName(), group.kind(), List.copyOf(group.months())))
                .toList();
    }

    @Override
    public List<AnnualCategoryItem> readItems(int ownerUserId, int categoryId,
            LocalDate from, LocalDate until) {
        return jdbc.query("""
                WITH movimentos AS (
                    SELECT 'LANCAMENTO' AS origem, l.id, l.categoria_id, l.mes_referencia AS mes,
                        l.descricao, l.entidade_id, l.valor, l.serie_id
                    FROM lancamento_financeiro l
                    WHERE l.owner_user_id = ? AND l.categoria_id = ?
                        AND l.mes_referencia >= ? AND l.mes_referencia < ?
                        AND l.status IN ('PREVISTO', 'EFETIVADO')
                    UNION ALL
                    SELECT 'PARCELA', p.id, purchase.categoria_id, f.mes_referencia,
                        purchase.descricao, purchase.entidade_id, p.valor, NULL::integer
                    FROM parcela_cartao p
                    JOIN compra_cartao purchase ON purchase.id = p.compra_cartao_id
                        AND purchase.owner_user_id = p.owner_user_id
                    JOIN fatura_cartao f ON f.id = p.fatura_cartao_id
                        AND f.owner_user_id = p.owner_user_id
                    WHERE p.owner_user_id = ? AND purchase.categoria_id = ?
                        AND f.mes_referencia >= ? AND f.mes_referencia < ?
                        AND ((f.status IN ('FECHADA', 'ATRASADA', 'PAGA')
                                AND p.status IN ('ATIVA', 'ESTORNADA'))
                            OR (f.status IN ('PROJETADA', 'ABERTA')
                                AND p.status = 'ATIVA'))
                    UNION ALL
                    SELECT 'CONTA_PAGAR', o.id, o.categoria_id,
                        date_trunc('month', COALESCE(p.pago_em, o.data_vencimento))::date,
                        o.descricao, o.entidade_id, o.valor, o.serie_id
                    FROM conta_pagar o
                    LEFT JOIN pagamento_conta_pagar p ON p.conta_pagar_id = o.id
                        AND p.owner_user_id = o.owner_user_id AND p.estornado_em IS NULL
                    WHERE o.owner_user_id = ? AND o.categoria_id = ? AND o.cancelada_em IS NULL
                        AND COALESCE(p.pago_em, o.data_vencimento) >= ?
                        AND COALESCE(p.pago_em, o.data_vencimento) < ?
                )
                SELECT m.origem, m.id,
                    COALESCE(NULLIF(BTRIM(m.descricao), ''), e.nome, 'Sem descrição'),
                    EXTRACT(MONTH FROM m.mes)::int, m.valor, m.serie_id
                FROM movimentos m
                JOIN categoria c ON c.id = m.categoria_id AND c.owner_user_id = ?
                LEFT JOIN entidade e ON e.id = m.entidade_id AND e.owner_user_id = ?
                ORDER BY m.mes, m.origem, m.id
                """, (rs, row) -> new AnnualCategoryItem(rs.getString(1), rs.getInt(2),
                rs.getString(3), rs.getInt(4), rs.getBigDecimal(5),
                (Integer) rs.getObject(6)),
                ownerUserId, categoryId, from, until,
                ownerUserId, categoryId, from, until,
                ownerUserId, categoryId, from, until, ownerUserId, ownerUserId);
    }

    private record Cell(int categoryId, String categoryName, Kind kind,
            LocalDate month, BigDecimal value) {
    }
}

-- Catálogo inicial da Rede Semeia para produção.
-- Seguro para reexecução: não cria categorias nem itens duplicados.
-- Execute depois de database/production.sql com o banco correto selecionado.

INSERT IGNORE INTO categoria (nome) VALUES
  ('Alimentos'),
  ('Higiene'),
  ('Vestuário');

INSERT INTO item (id_categoria, nome, unidade)
SELECT c.id_categoria, dados.nome, dados.unidade
FROM categoria c
JOIN (
  SELECT 'Alimentos' AS categoria, 'Arroz 5 kg' AS nome, 'pacote' AS unidade
  UNION ALL SELECT 'Alimentos', 'Feijão 1 kg', 'pacote'
  UNION ALL SELECT 'Alimentos', 'Óleo de soja 900 ml', 'garrafa'
  UNION ALL SELECT 'Alimentos', 'Leite em pó 400 g', 'lata'
  UNION ALL SELECT 'Higiene', 'Sabonete', 'unidade'
  UNION ALL SELECT 'Higiene', 'Creme dental', 'unidade'
  UNION ALL SELECT 'Higiene', 'Fralda infantil', 'pacote'
  UNION ALL SELECT 'Vestuário', 'Agasalho', 'peça'
  UNION ALL SELECT 'Vestuário', 'Cobertor', 'unidade'
) AS dados ON dados.categoria = c.nome
ON DUPLICATE KEY UPDATE unidade = VALUES(unidade);

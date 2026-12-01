"""Classificação das falas do motorista: negação não vira alerta crítico (achado no e2e no celular)."""
import pytest

from app.servicos.alertas import classificar


@pytest.mark.parametrize("fala", [
    "A carga chegou inteira. Na viagem levou umas 2 horas e não teve nenhum problema.",
    "caminhão está bom e a carga está bem amarrada. Sem avaria.",
    "Nenhum problema por aqui.",
    "Não vou atrasar, tô no horário.",
])
def test_negacao_nao_gera_alerta_critico(fala):
    assert classificar(fala).prioridade != "critico"


@pytest.mark.parametrize("fala,tipo", [
    ("O pneu furou na BR-381", "problema"),
    ("Tive um problema no freio", "problema"),
    ("Sem problema no caminhão, mas o pneu furou agora", "problema"),
    ("Vou atrasar uns 40 minutos", "atraso"),
    # Falsos negativos que uma negação larga demais criava (achado pelo judge):
    ("Não posso seguir porque quebrou", "problema"),
    ("Não consigo andar, o pneu furou", "problema"),
    ("Não sei o que fazer, teve um acidente na pista", "problema"),
])
def test_problema_e_atraso_continuam_criticos(fala, tipo):
    alerta = classificar(fala)
    assert (alerta.tipo, alerta.prioridade) == (tipo, "critico")


def test_descarga_e_chegada_seguem_iguais():
    assert classificar("Pronto, terminei a descarga.").tipo == "descarga"
    assert classificar("Cheguei na portaria").tipo == "chegada"

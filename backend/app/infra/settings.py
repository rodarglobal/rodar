"""Configuração. Em Docker vem do .env (env_file do compose)."""
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

FILLER_PADRAO = [
    "Só um instante, tô vendo aqui.",
    "Peraí, deixa eu registrar.",
    "Um segundinho, parceiro.",
]


class Settings(BaseSettings):
    # LiveKit: transporte WebRTC, dispatch do agente e telefonia SIP.
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    livekit_agent_name: str = "rodar-voice-agent"
    livekit_llm_url: str = "http://api:8000/v1"
    livekit_model: str = "google/gemini-3.8-live"
    livekit_voice: str = "Charon"
    # Reserva quando o LiveKit Inference fica sem crédito de realtime (429 do gateway): o GPT-Live direto na
    # OpenAI, com a mesma `llm_api_key` (`gpt-realtime*` também serve). Modelo vazio (ou sem chave) desliga.
    livekit_reserva_modelo: str = "gpt-live-1"
    livekit_reserva_voz: str = "cedar"
    # Consulta de cota do LiveKit Inference antes de cada sessão: curta, para a troca pela reserva não atrasar
    # a voz. Sem resposta no prazo, segue no modelo principal.
    voz_consulta_cota_s: float = Field(default=2, gt=0, le=10)
    # Tempo para um processo de conversa do worker ficar pronto. O padrão do LiveKit (10 s) estourava logo
    # depois do deploy, o processo era morto e recriado sem parar e a CPU ficava em 100%.
    voz_init_processo_s: float = Field(default=60, gt=0, le=300)
    # Validade do token curto que o painel pede em POST /livekit/token (teste de voz ao vivo).
    livekit_token_validade_min: float = Field(default=60, gt=0, le=24 * 60)
    # Vocabulário da operação incluído nas instruções do modelo realtime.
    asr_keywords: list[str] = [
        "AvisAI", "doca", "portaria", "pátio", "descarga", "descarreguei", "estadia", "franquia", "recebimento",
        "recebedor", "CCO", "central", "nota fiscal", "NF-e", "CT-e", "DANFE", "palete", "paletes", "toneladas",
        "lacre", "canhoto", "avaria", "retirada", "check-in", "ocorrência", "fila", "placa", "frete",
    ]
    filler_words: list[str] = FILLER_PADRAO
    filler_espera_ms: int = 1500

    # Ligação ao recebedor: rtc (plano B, navegador) | sip (plano A, telefone)
    recebedor_modo: str = "rtc"
    livekit_sip_trunk_id: str = ""
    livekit_sip_from_number: str = ""
    recebedor_telefone_e164: str = "+5519900000002"

    # Telefonia do agente: Twilio PSTN é a primeira tentativa; LiveKit RTC atende no navegador.
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    twilio_operator_phone_e164: str = ""
    twilio_supervisor_phone_e164: str = ""
    chamada_operador_timeout_s: float = 30
    # Depois do 201 do Twilio, quanto esperar a chamada sair da fila (falha imediata cai no fallback
    # na hora), por quanto tempo acompanhar até alguém atender e de quanto em quanto consultar.
    twilio_confirmacao_s: float = 8
    twilio_acompanhar_s: float = 120
    twilio_intervalo_s: float = 2
    # Demo pública: a voz ao vivo do painel abre uma sessão de motorista na rota de demonstração (o agente
    # tem as ferramentas e comanda o celular simulado) e o visitante pode receber a ligação do agente ao
    # recebedor no próprio celular. Limites porque cada sessão/ligação custa e o número pode ser de terceiros.
    # Os tetos ficam no Postgres (tabela uso_demo): valem depois de reinício e do reset da rota de demonstração.
    # Os "por IP" são por visitante; os demais são globais, somando todos os visitantes.
    demo_rota_id: int = 2
    demo_sessoes_por_ip: int = 10
    demo_sessoes_por_dia: int = 60
    # Enquanto a sessão de um visitante está ativa e tem menos que isto, outro visitante não reinicia a rota.
    demo_sessao_reserva_s: float = 300
    demo_ligacao_janela_numero_s: float = 600
    demo_ligacoes_por_ip: int = 3
    demo_ligacoes_por_hora: int = 8
    demo_ligacoes_por_dia: int = 20
    demo_ligacao_max_s: float = 180
    demo_tours_por_ip: int = 10
    # Um tour dura no máximo demo_tour_max_s: contar os abertos nesse intervalo limita os simultâneos.
    demo_tours_simultaneos: int = 6
    demo_tours_por_dia: int = 60
    demo_tour_max_s: float = 900
    # Quantos proxies nossos ficam na frente da api. Cada um acrescenta um valor ao fim do X-Forwarded-For;
    # o que o cliente manda fica no começo e não vale. Na AWS são 2 (CloudFront e ALB). 0 ignora o cabeçalho.
    proxies_confiaveis: int = Field(default=2, ge=0, le=5)

    # O agente usa este gateway para executar ferramentas e registrar eventos no backend.
    llm_api_key: str = ""
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    llm_max_tokens: int = 150

    # Acesso: token JWT assinado no /auth/sso. Ligado por padrão: escrita exige token, ações da central exigem
    # papel "cco" e o motorista só mexe na própria rota. Desligue (AUTH_OBRIGATORIA=false) só em desenvolvimento.
    auth_obrigatoria: bool = True
    auth_segredo: str = ""
    auth_token_validade_h: float = 12
    # Origens permitidas no CORS (painel web). "*" libera tudo; use só em desenvolvimento.
    # https://rodar-web-beta.vercel.app: painel rodar-web em produção. Esse default é o que vale no deploy
    # temporário da Vercel (rodar-backend-five.vercel.app) — lá não há CORS_ORIGENS no painel, então cai aqui;
    # ver infra/envs/dev/variables.tf (cors_origins) pro equivalente no deploy persistente da AWS.
    cors_origens: list[str] = [
        "http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173",
        "http://localhost:8081", "http://localhost:19006", "https://rodar-web-beta.vercel.app",
    ]
    # Ligações disparadas à mão (CCO, atalhos de demo): no máximo N por rota a cada janela. 0 desliga.
    ligacoes_manuais_max: int = 5
    ligacoes_manuais_janela_s: float = 600

    # Público / túnel
    public_url: str = ""
    tunnel_metrics_url: str = ""

    # Geocodificação do endereço digitado no cadastro de rota: nominatim | "" (desligada).
    # A instância pública do Nominatim aceita 1 req/s; para produção, use instância própria ou outro provedor.
    geocodificacao_provedor: str = "nominatim"
    geocodificacao_url: str = "https://nominatim.openstreetmap.org"
    geocodificacao_pais: str = "br"
    geocodificacao_user_agent: str = "AvisAI-backend/0.1"
    geocodificacao_intervalo_s: float = Field(default=1.0, ge=0)

    # Banco
    database_url: str = "postgresql+psycopg://avisai:avisai@db:5432/avisai"

    # Sha curto do commit publicado nesta imagem (setado no build, ver backend/Dockerfile e o job `deploy`
    # do ci.yml). "dev" fora de um build de CI; `/health` expõe para o smoke test confirmar qual commit
    # está no ar — a tag `:latest` é mutável, então só o status HTTP não diz qual versão subiu.
    git_sha: str = "dev"

    # Arquivos da viagem: conteúdo persistente, separado dos documentos fiscais fictícios.
    arquivos_dir: str = "data/arquivos"
    arquivos_max_bytes: int = Field(default=10 * 1024 * 1024, gt=0, le=100 * 1024 * 1024)
    # Falas gravadas sem sinal (offline-first): o app guarda o áudio e manda quando a rede volta.
    falas_offline_dir: str = "data/falas_offline"
    falas_offline_max_bytes: int = Field(default=5 * 1024 * 1024, gt=0, le=50 * 1024 * 1024)
    stt_model: str = "gpt-4o-mini-transcribe"  # transcrição na API do LLM (mesma chave e URL)
    fuso_utc_horas: int = -3  # horário falado ao motorista (Brasília, sem horário de verão)

    # Ritmo da demo
    cco_intervalo_s: float = 20
    cco_max_tentativas: int = 3
    chamado_cco_intervalo_s: float = 30
    chamado_cco_max_tentativas: int = 5
    estadia_aceleracao: float = 1
    estadia_valor_t_h: float = 2.50
    estadia_franquia_h: float = 5
    ligar_recebedor_na_aproximacao: bool = True  # fluxo do repo de ideias: avisa o recebedor antes de chegar
    ligacao_timeout_s: float = 180
    ligacao_poll_s: float = 5
    encerrar_ligacao_apos_s: float = 20
    velocidade_padrao_kmh: float = 60
    divergencia_gps_max_m: float = 500
    model_config = SettingsConfigDict(extra="ignore", env_file=None, populate_by_name=True)

    def livekit_configurada(self) -> bool:
        return bool(self.livekit_url and self.livekit_api_key and self.livekit_api_secret)

    def twilio_configurada(self) -> bool:
        return bool(self.twilio_account_sid and self.twilio_auth_token and self.twilio_from_number)

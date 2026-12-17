import type { Language } from '@/types/flow';
import type { MessageKey } from '@/lib/i18n';

type Localized = Record<Language, string>;

export interface Template {
  id: string;
  nameKey: MessageKey;
  descriptionKey: MessageKey;
  /** Código Mermaid de la plantilla en el idioma indicado. */
  build: (language: Language) => string;
}

/** Sustituye `{clave}` por el texto localizado. */
function fill(code: string, labels: Record<string, Localized>, language: Language): string {
  return code.replace(/\{(\w+)\}/g, (match, key: string) => labels[key]?.[language] ?? match);
}

const L = (es: string, pt: string, en: string): Localized => ({ es, pt, en });

export const TEMPLATES: readonly Template[] = [
  {
    id: 'login',
    nameKey: 'template.login.name',
    descriptionKey: 'template.login.desc',
    build: (language) =>
      fill(
        `flowchart TD
    A([{start}]) --> B[/{credentials}/]
    B --> C[[{validate}]]
    C --> D{{valid}}
    D -->|{yes}| E[({session})]
    E --> F([{home}])
    D -->|{no}| G[{count}]
    G --> H{{tooMany}}
    H -->|{no}| I[/{showError}/]
    I --> B
    H -->|{yes}| J@{ shape: delay, label: "{lock}" }
    J --> K@{ shape: doc, label: "{email}" }
    K --> L([{end}])
    style J fill:#fee2e2,stroke:#dc2626
`,
        {
          start: L('Inicio', 'Início', 'Start'),
          credentials: L('Usuario y contraseña', 'Usuário e senha', 'Username and password'),
          validate: L('Validar credenciales', 'Validar credenciais', 'Validate credentials'),
          valid: L('¿Correctas?', 'Corretas?', 'Valid?'),
          yes: L('Sí', 'Sim', 'Yes'),
          no: L('No', 'Não', 'No'),
          session: L('Crear sesión', 'Criar sessão', 'Create session'),
          home: L('Panel principal', 'Painel principal', 'Dashboard'),
          count: L('Sumar intento fallido', 'Somar tentativa falha', 'Count failed attempt'),
          tooMany: L('¿3 intentos?', '3 tentativas?', '3 attempts?'),
          showError: L('Mostrar error', 'Mostrar erro', 'Show error'),
          lock: L('Bloquear 15 minutos', 'Bloquear 15 minutos', 'Lock for 15 minutes'),
          email: L('Aviso por correo', 'Aviso por e-mail', 'Email alert'),
          end: L('Fin', 'Fim', 'End'),
        },
        language,
      ),
  },
  {
    id: 'approval',
    nameKey: 'template.approval.name',
    descriptionKey: 'template.approval.desc',
    build: (language) =>
      fill(
        `flowchart LR
    subgraph L1 [{requester}]
        A([{start}]) --> B@{ shape: doc, label: "{form}" }
        F@{ shape: rounded, label: "{fix}" }
        J([{done}])
    end
    subgraph L2 [{manager}]
        C{{approveM}}
    end
    subgraph L3 [{finance}]
        D{{budget}}
        E[{pay}]
        G[({record})]
    end
    B --> C
    C -->|{no}| F
    F --> B
    C -->|{yes}| D
    D -->|{no}| F
    D -->|{yes}| E
    E --> G
    G --> J

%% @layout {"lanes":["L1","L2","L3"]}
`,
        {
          requester: L('Solicitante', 'Solicitante', 'Requester'),
          manager: L('Gerente', 'Gerente', 'Manager'),
          finance: L('Finanzas', 'Financeiro', 'Finance'),
          start: L('Necesidad de compra', 'Necessidade de compra', 'Purchase need'),
          form: L('Formulario de solicitud', 'Formulário de solicitação', 'Request form'),
          fix: L('Corregir solicitud', 'Corrigir solicitação', 'Fix request'),
          done: L('Solicitud cerrada', 'Solicitação encerrada', 'Request closed'),
          approveM: L('¿Aprueba?', 'Aprova?', 'Approve?'),
          budget: L('¿Hay presupuesto?', 'Há orçamento?', 'Budget available?'),
          pay: L('Emitir pago', 'Emitir pagamento', 'Issue payment'),
          record: L('Registrar en ERP', 'Registrar no ERP', 'Record in ERP'),
          yes: L('Sí', 'Sim', 'Yes'),
          no: L('No', 'Não', 'No'),
        },
        language,
      ),
  },
  {
    id: 'checkout',
    nameKey: 'template.checkout.name',
    descriptionKey: 'template.checkout.desc',
    build: (language) =>
      fill(
        `flowchart TD
    A([{start}]) --> B[/{cart}/]
    B --> C{{logged}}
    C -->|{no}| D[[{login}]]
    D --> E
    C -->|{yes}| E[/{address}/]
    E --> F@{ shape: manual-input, label: "{payment}" }
    F --> G{{approved}}
    G -->|{no}| H[/{payError}/]
    H --> F
    G -->|{yes}| I[({order})]
    I --> J@{ shape: docs, label: "{invoice}" }
    J --> K([{end}])
`,
        {
          start: L('Cliente en la tienda', 'Cliente na loja', 'Customer in store'),
          cart: L('Revisar carrito', 'Revisar carrinho', 'Review cart'),
          logged: L('¿Ha iniciado sesión?', 'Está logado?', 'Signed in?'),
          login: L('Iniciar sesión o registrarse', 'Entrar ou cadastrar', 'Sign in or register'),
          yes: L('Sí', 'Sim', 'Yes'),
          no: L('No', 'Não', 'No'),
          address: L('Dirección de envío', 'Endereço de entrega', 'Shipping address'),
          payment: L('Datos de pago', 'Dados de pagamento', 'Payment details'),
          approved: L('¿Pago aprobado?', 'Pagamento aprovado?', 'Payment approved?'),
          payError: L('Pago rechazado', 'Pagamento recusado', 'Payment declined'),
          order: L('Guardar pedido', 'Salvar pedido', 'Save order'),
          invoice: L('Factura y confirmación', 'Nota fiscal e confirmação', 'Invoice and confirmation'),
          end: L('Pedido realizado', 'Pedido realizado', 'Order placed'),
        },
        language,
      ),
  },
  {
    id: 'support',
    nameKey: 'template.support.name',
    descriptionKey: 'template.support.desc',
    build: (language) =>
      fill(
        `flowchart TD
    A@{ shape: sm-circ, label: "" } --> B[/{ticket}/]
    B --> C@{ shape: hex, label: "{classify}" }
    C --> D{{priority}}
    D -->|{high}| E[{escalate}]
    D -->|{normal}| F[{queue}]
    F --> G@{ shape: delay, label: "{wait}" }
    G --> H
    E --> H[{solve}]
    H --> I{{resolved}}
    I -->|{no}| H
    I -->|{yes}| J@{ shape: doc, label: "{survey}" }
    J --> K@{ shape: fr-circ, label: "" }
    N@{ shape: brace, label: "{note}" }
`,
        {
          ticket: L('Cliente abre ticket', 'Cliente abre chamado', 'Customer opens ticket'),
          classify: L('Clasificar categoría', 'Classificar categoria', 'Classify category'),
          priority: L('¿Prioridad?', 'Prioridade?', 'Priority?'),
          high: L('Alta', 'Alta', 'High'),
          normal: L('Normal', 'Normal', 'Normal'),
          escalate: L('Escalar a nivel 2', 'Escalar para nível 2', 'Escalate to tier 2'),
          queue: L('Cola de nivel 1', 'Fila do nível 1', 'Tier 1 queue'),
          wait: L('Esperar turno', 'Aguardar vez', 'Wait for turn'),
          solve: L('Diagnosticar y resolver', 'Diagnosticar e resolver', 'Diagnose and solve'),
          resolved: L('¿Resuelto?', 'Resolvido?', 'Resolved?'),
          yes: L('Sí', 'Sim', 'Yes'),
          no: L('No', 'Não', 'No'),
          survey: L('Encuesta de satisfacción', 'Pesquisa de satisfação', 'Satisfaction survey'),
          note: L('SLA: respuesta en 4 h', 'SLA: resposta em 4 h', 'SLA: reply within 4 h'),
        },
        language,
      ),
  },
  {
    id: 'cicd',
    nameKey: 'template.cicd.name',
    descriptionKey: 'template.cicd.desc',
    build: (language) =>
      fill(
        `flowchart LR
    A([git push]) --> B
    subgraph G1 [{build}]
        B[{install}] --> C[[{compile}]]
    end
    subgraph G2 [{test}]
        D[{unit}] --> E[{e2e}]
    end
    subgraph G3 [{deploy}]
        F{{branch}} -->|main| G[{prod}]
        F -->|{other}| H[{preview}]
    end
    C --> D
    E --> I{{passed}}
    I -->|{yes}| F
    I -.->|{no}| J@{ shape: bolt, label: "{notify}" }
    G --> K([{live}])
`,
        {
          build: L('Build', 'Build', 'Build'),
          test: L('Pruebas', 'Testes', 'Tests'),
          deploy: L('Despliegue', 'Deploy', 'Deploy'),
          install: L('Instalar dependencias', 'Instalar dependências', 'Install dependencies'),
          compile: L('Compilar', 'Compilar', 'Compile'),
          unit: L('Tests unitarios', 'Testes unitários', 'Unit tests'),
          e2e: L('Tests E2E', 'Testes E2E', 'E2E tests'),
          passed: L('¿Todo en verde?', 'Tudo verde?', 'All green?'),
          branch: L('¿Rama?', 'Branch?', 'Branch?'),
          other: L('otra', 'outra', 'other'),
          prod: L('Desplegar en producción', 'Publicar em produção', 'Deploy to production'),
          preview: L('Entorno de vista previa', 'Ambiente de prévia', 'Preview environment'),
          yes: L('Sí', 'Sim', 'Yes'),
          no: L('No', 'Não', 'No'),
          notify: L('Avisar al equipo', 'Avisar a equipe', 'Notify team'),
          live: L('En producción', 'Em produção', 'Live'),
        },
        language,
      ),
  },
  {
    id: 'loop',
    nameKey: 'template.loop.name',
    descriptionKey: 'template.loop.desc',
    build: (language) =>
      fill(
        `flowchart TD
    A([{start}]) --> B[/{readN}/]
    B --> C["{init}"]
    C --> D@{ shape: notch-pent, label: "{loop}" }
    D --> E["{sum}"]
    E --> F["{inc}"]
    F --> G{"{done}"}
    G -->|{no}| D
    G -->|{yes}| H[/{print}/]
    H --> I([{end}])
`,
        {
          start: L('Inicio', 'Início', 'Start'),
          readN: L('Leer N', 'Ler N', 'Read N'),
          init: L('suma = 0, i = 1', 'soma = 0, i = 1', 'sum = 0, i = 1'),
          loop: L('Mientras i ≤ N', 'Enquanto i ≤ N', 'While i ≤ N'),
          sum: L('suma = suma + i', 'soma = soma + i', 'sum = sum + i'),
          inc: L('i = i + 1', 'i = i + 1', 'i = i + 1'),
          done: L('¿i > N?', 'i > N?', 'i > N?'),
          yes: L('Sí', 'Sim', 'Yes'),
          no: L('No', 'Não', 'No'),
          print: L('Mostrar suma', 'Mostrar soma', 'Print sum'),
          end: L('Fin', 'Fim', 'End'),
        },
        language,
      ),
  },
  {
    id: 'onboarding',
    nameKey: 'template.onboarding.name',
    descriptionKey: 'template.onboarding.desc',
    build: (language) =>
      fill(
        `flowchart TD
    A([{hired}]) --> B@{ shape: docs, label: "{docs}" }
    B --> C@{ shape: fork, label: "" }
    C --> D[{account}]
    C --> E[{equipment}]
    C --> F[{training}]
    D --> G@{ shape: fork, label: "" }
    E --> G
    F --> G
    G --> H@{ shape: rounded, label: "{firstDay}" }
    H --> I{{trial}}
    I -->|{yes}| J([{welcome}])
    I -->|{no}| K@{ shape: doc, label: "{feedback}" }
`,
        {
          hired: L('Candidato contratado', 'Candidato contratado', 'Candidate hired'),
          docs: L('Contrato y documentos', 'Contrato e documentos', 'Contract and documents'),
          account: L('Crear cuentas y accesos', 'Criar contas e acessos', 'Create accounts and access'),
          equipment: L('Preparar equipo', 'Preparar equipamento', 'Prepare equipment'),
          training: L('Plan de formación', 'Plano de treinamento', 'Training plan'),
          firstDay: L('Primer día con mentor', 'Primeiro dia com mentor', 'First day with mentor'),
          trial: L('¿Supera el periodo de prueba?', 'Passou no período de experiência?', 'Passes probation?'),
          yes: L('Sí', 'Sim', 'Yes'),
          no: L('No', 'Não', 'No'),
          welcome: L('Integrado al equipo', 'Integrado à equipe', 'Part of the team'),
          feedback: L('Informe de seguimiento', 'Relatório de acompanhamento', 'Follow-up report'),
        },
        language,
      ),
  },
  {
    id: 'etl',
    nameKey: 'template.etl.name',
    descriptionKey: 'template.etl.desc',
    build: (language) =>
      fill(
        `flowchart LR
    A[(CRM)] --> D
    B@{ shape: docs, label: "{files}" } --> D
    C@{ shape: h-cyl, label: "{api}" } --> D
    D@{ shape: tri, label: "{extract}" } --> E[{clean}]
    E --> F{{quality}}
    F -->|{ok}| G@{ shape: lin-cyl, label: "{warehouse}" }
    F -->|{fail}| H@{ shape: win-pane, label: "{quarantine}" }
    G --> I@{ shape: curv-trap, label: "{dashboard}" }
`,
        {
          files: L('Hojas de cálculo', 'Planilhas', 'Spreadsheets'),
          api: L('API externa', 'API externa', 'External API'),
          extract: L('Extraer', 'Extrair', 'Extract'),
          clean: L('Limpiar y transformar', 'Limpar e transformar', 'Clean and transform'),
          quality: L('¿Calidad OK?', 'Qualidade OK?', 'Quality OK?'),
          ok: L('sí', 'sim', 'yes'),
          fail: L('no', 'não', 'no'),
          warehouse: L('Data warehouse', 'Data warehouse', 'Data warehouse'),
          quarantine: L('Cuarentena', 'Quarentena', 'Quarantine'),
          dashboard: L('Panel de métricas', 'Painel de métricas', 'Metrics dashboard'),
        },
        language,
      ),
  },
];

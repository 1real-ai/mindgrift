# Contribuindo com o Mindgrift

[English](CONTRIBUTING.md) | **Português (Brasil)**

## Configuração rápida

```bash
# 1. Clonar
git clone https://github.com/1real-ai/mindgrift.git
cd mindgrift

# 2. Instalar as dependências Python
pip3 install boto3

# 3. Configurar as credenciais da AWS
# Use a chave de acesso que você recebeu em particular (nunca faça commit dela):
aws configure --profile mindgrift
# Digite: Access Key ID, Secret Access Key, região: us-east-1
# Windows: rode install.bat no lugar de ./install.sh

# 4. Definir variáveis de ambiente (adicione ao ~/.zshrc)
export MINDGRIFT_VAULT="$HOME/vault"
export MINDGRIFT_AWS_PROFILE="mindgrift"
export MINDGRIFT_MODEL="us.anthropic.claude-haiku-4-5-20251001-v1:0"

# 5. Criar o vault se você ainda não tiver um
mkdir -p ~/vault

# 6. Instalar o native host
chmod +x install.sh fix-native-host.sh jarvis-host.py
./install.sh

# 7. Carregar a extensão no Chrome
# chrome://extensions → Modo do desenvolvedor → Carregar sem compactação → selecione esta pasta

# 8. Testar
# Cmd+Shift+Y em qualquer página
```

## Fazendo alterações

```bash
# Criar uma branch de funcionalidade
git checkout -b feat/sua-alteracao

# Edite e teste localmente (Cmd+Shift+Y, confira /tmp/jarvis-host.log)

# Commit
git add -A
git commit -m "feat: descrição da alteração"

# Push + PR
git push origin feat/sua-alteracao
# Abra o PR no GitHub
```

## Nome das branches

- `feat/` — funcionalidade nova
- `fix/` — correção de bug
- `docs/` — apenas documentação

## Arquivos principais

| Arquivo | O que faz |
|---|---|
| `jarvis-host.py` | Native host em Python: chamadas ao LLM, busca no vault, ações no navegador |
| `content.js` | Injetado em toda página: captura o DOM e a interface da barra lateral |
| `background.js` | Service worker: faz a ponte entre a extensão e o native host |
| `manifest.json` | Configuração da extensão do Chrome |
| `sidebar.css` | Estilo da barra lateral |
| `sidepanel.html` | HTML do painel lateral |

## Variáveis de ambiente

| Variável | Padrão | O que é |
|---|---|---|
| `MINDGRIFT_VAULT` | `~/vault` | Caminho do seu vault em Markdown |
| `MINDGRIFT_AWS_PROFILE` | `mindgrift` | Nome do perfil da AWS CLI |
| `MINDGRIFT_AWS_REGION` | `us-east-1` | Região da AWS para o Bedrock |
| `MINDGRIFT_MODEL` | `us.anthropic.claude-haiku-4-5-*` | ID do modelo no Bedrock |

## Logs

```bash
tail -f /tmp/jarvis-host.log
```

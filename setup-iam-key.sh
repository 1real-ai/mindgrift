#!/bin/bash
set -e

echo "🔑 Configuring an IAM access key for mindgrift..."
echo ""
echo "Option A: create a new IAM user (needs admin permission)"
echo "Option B: use an existing access key"
echo ""
echo "Escolha (A/B):"
read -r CHOICE

if [ "$CHOICE" = "A" ] || [ "$CHOICE" = "a" ]; then
  echo ""
  echo "1. Fazendo login SSO..."
  AWS_REGION=us-east-1 aws login --remote --profile mindgrift-admin

  echo ""
  echo "2. Criando IAM user mindgrift..."
  aws iam create-user --user-name mindgrift --profile mindgrift-admin 2>/dev/null || echo "User already exists"

  echo ""
  echo "3. Attach Bedrock policy..."
  aws iam attach-user-policy \
    --user-name mindgrift \
    --policy-arn arn:aws:iam::aws:policy/AmazonBedrockFullAccess \
    --profile mindgrift-admin 2>/dev/null || echo "Policy already attached"

  echo ""
  echo "4. Criando access key..."
  KEY_OUTPUT=$(aws iam create-access-key --user-name mindgrift --profile mindgrift-admin)

  ACCESS_KEY=$(echo "$KEY_OUTPUT" | python3 -c "import sys, json; print(json.load(sys.stdin)['AccessKey']['AccessKeyId'])")
  SECRET_KEY=$(echo "$KEY_OUTPUT" | python3 -c "import sys, json; print(json.load(sys.stdin)['AccessKey']['SecretAccessKey'])")

else
  echo ""
  echo "Cole o Access Key ID:"
  read -r ACCESS_KEY

  echo "Cole o Secret Access Key:"
  read -rs SECRET_KEY
fi

# Write to credentials file
AWS_DIR="$HOME/.aws"
mkdir -p "$AWS_DIR"
chmod 700 "$AWS_DIR"

CREDS_FILE="$AWS_DIR/credentials"

# Remove old mindgrift profile if exists
if [ -f "$CREDS_FILE" ]; then
  python3 << EOF
import re
with open('$CREDS_FILE') as f:
    content = f.read()

# Remove old mindgrift section
content = re.sub(r'\[mindgrift\].*?(?=\n\[|\Z)', '', content, flags=re.DOTALL)

with open('$CREDS_FILE', 'w') as f:
    f.write(content.strip() + '\n\n')
EOF
fi

# Append new credentials
cat >> "$CREDS_FILE" <<EOF
[mindgrift]
aws_access_key_id = $ACCESS_KEY
aws_secret_access_key = $SECRET_KEY
region = us-east-1
EOF

chmod 600 "$CREDS_FILE"

echo ""
echo "✅ Credentials salvas em ~/.aws/credentials"

# Update jarvis-host.py
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
sed -i '' 's/AWS_PROFILE = "mindgrift-admin"/AWS_PROFILE = "mindgrift"/' "$SCRIPT_DIR/jarvis-host.py"

echo "✅ jarvis-host.py updated"
echo ""
echo "Teste: python3 -c 'import boto3; boto3.Session(profile_name=\"mindgrift\").client(\"bedrock-runtime\", region_name=\"us-east-1\").list_foundation_models()'"

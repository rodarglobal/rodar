variable "aws_profile" {
  description = "Perfil AWS CLI usado para provisionar o bootstrap (conta AWS de desenvolvimento)."
  type        = string
  default     = "cdk-manager-dev"
}

variable "region" {
  description = "Região AWS."
  type        = string
  default     = "us-east-1"
}

variable "account_id" {
  description = "Account ID da conta AWS onde o bootstrap é criado (passe por TF_VAR_account_id ou terraform.tfvars; não fica versionado)."
  type        = string
}

variable "project" {
  description = "Nome do projeto, usado para nomear o bucket de state e a tabela de lock."
  type        = string
  default     = "rodar-backend"
}

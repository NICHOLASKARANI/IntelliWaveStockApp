# IntelliWaveStockApp - Deployment Guide

## Overview

This document covers the deployment procedures for IntelliWaveStockApp across different environments.

## Architecture
┌─────────────────────────────────────────────────────────────┐
│ PRODUCTION │
│ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌───────────────┐ │
│ │Cloudflare│ │ AWS │ │ AWS │ │ AWS WAF │ │
│ │ DNS │──│ CDN │──│ ALB │──│ Shield │ │
│ └─────────┘ └─────────┘ └────┬────┘ └───────────────┘ │
│ │ │
│ ┌─────────────┴─────────────┐ │
│ │ EKS Cluster │ │
│ │ ┌─────────┐ ┌──────────┐ │ │
│ │ │API Pods │ │ Web Pods │ │ │
│ │ │ (3+) │ │ (3+) │ │ │
│ │ └─────────┘ └──────────┘ │ │
│ └───────────────────────────┘ │
│ │ │
│ ┌─────────────┼─────────────┐ │
│ │ │ │ │
│ ┌─────┴─────┐ ┌────┴────┐ ┌──────┴──────┐ │
│ │ RDS │ │ Redis │ │ S3 │ │
│ │ PostgreSQL│ │ Cluster │ │ Storage │ │
│ │ Multi-AZ │ │ 3 nodes│ │ │ │
│ └───────────┘ └─────────┘ └─────────────┘ │
└─────────────────────────────────────────────────────────────┘

## Prerequisites

- Node.js 20+
- pnpm 8+
- Docker & Docker Compose
- AWS CLI configured
- kubectl configured
- Terraform 1.5+

## Environment Setup

### 1. Clone Repository

```bash
git clone https://github.com/intelliwave/intelliwavestockapp.git
cd intelliwavestockapp
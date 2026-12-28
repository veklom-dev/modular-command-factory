# Base Sepolia Testnet Deployment Kit

**Status:** Template ready — awaiting the 10 Solidity files (`VeklomSlashingGate`, `VeklomSafetyRegistry`, `VeklomAuthorityGate`, `foundry.toml`) and your 5 public addresses.  
*(Those contract files are not currently present under `C:\Users\veklom\.gemini\antigravity\scratch`, and Foundry is not currently in `PATH` in this environment.)*

## 1. Install Foundry (Windows / WSL2 or Git Bash)

```powershell
# Recommended: run inside WSL2 Ubuntu or Git Bash
curl -L https://foundry.paradigm.xyz | bash
foundryup
forge --version
```

## 2. Create a Fresh Testnet Wallet (Never Paste Keys in Chat)

```bash
cast wallet new
```

Fund the **public address** with free Base Sepolia ETH from the official Base Sepolia faucet (Chain ID `84532`, RPC `https://sepolia.base.org`).

## 3. Configure Environment

Copy `.env.example` to `.env` in your Foundry project root and fill in:
- `DEPLOYER_ADDRESS`
- `SINK_DEFILLAMA`
- `SINK_BASE_SAFE`
- `SINK_COMMUNITY`
- `SINK_FOUNDER`

## 4. Dry-Run Simulation (No Broadcast)

```bash
forge test -vv
forge script script/DeployBaseSepolia.s.sol:DeployBaseSepolia \
  --rpc-url "$BASE_SEPOLIA_RPC_URL" \
  -vvvv
```

## 5. Broadcast to Base Sepolia Testnet

```bash
forge script script/DeployBaseSepolia.s.sol:DeployBaseSepolia \
  --rpc-url "$BASE_SEPOLIA_RPC_URL" \
  --broadcast \
  --interactive \
  -vvvv
```

*(Using `--interactive` prompts for the private key locally without writing it to shell history or chat.)*

## 6. Next Step

Once the 10 `.sol` files + `foundry.toml` are copied into this workspace (or you share their folder path and the 5 public addresses), `script/DeployBaseSepolia.s.sol` can be generated against the **exact constructor signatures** and dry-run verified.

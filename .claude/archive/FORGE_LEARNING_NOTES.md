# Foundry & Forge Learning Notes

## 📅 Session: September 18, 2025

### 🎯 What We Accomplished
- Deployed upgradeable NFT contract using implementation + proxy pattern
- Learned Anvil local blockchain and Foundry deployment scripts
- Successfully minted first NFT through proxy contract
- Understood why upgradeable contracts need special initialization patterns

---

## 🔧 Anvil - Local Blockchain

### Starting Anvil
```bash
anvil
```

**Default Configuration:**
- Port: `8545`
- Chain ID: `31337`
- RPC URL: `http://127.0.0.1:8545`
- Provides 10 test accounts with 10,000 ETH each

### Managing Anvil Processes
```bash
# Find running Anvil processes
ps aux | grep anvil

# Kill specific Anvil process
kill [PID]

# Kill by port if stuck
lsof -ti:8545 | xargs kill
```

### Test Accounts (Always Same)
```
Account #0: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
Private Key: 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

---

## 📝 Deployment Scripts

### Basic Structure
```solidity
// Import Forge tools
import {Script, console} from "forge-std/Script.sol";
import {YourContract} from "../src/YourContract.sol";

contract DeployScript is Script {
    function run() public {
        vm.startBroadcast();  // Start recording transactions

        // Deployment logic here

        vm.stopBroadcast();   // Stop recording
    }
}
```

### Key Concepts Learned

**`vm.startBroadcast() / vm.stopBroadcast()`**
- Marks transaction boundaries
- Everything between them gets sent to blockchain
- Without these, it's just simulation

**Contract Deployment Syntax**
```solidity
ContractType variableName = new ContractConstructor();
// Example:
NonFungibleMemory implementation = new NonFungibleMemory();
```

**Memory vs Storage**
- `memory` = Temporary during function execution (cheap)
- `storage` = Permanent on blockchain (expensive)
- Use `memory` for deployment data

---

## 🔄 Upgradeable Contract Pattern

### Why Two Contracts?

**Implementation Contract:**
- Contains actual logic
- Locked with `_disableInitializers()`
- Cannot be used directly (security feature)
- Acts as "template"

**Proxy Contract:**
- Points to implementation
- Holds the state
- Can be initialized
- What users interact with

### The Flow
```
1. Deploy Implementation → Constructor runs → _disableInitializers() locks it
2. Deploy Proxy → Points to implementation → Calls initialize()
3. Users → Interact with Proxy → Delegates to Implementation
```

### Complete Deployment Script
```solidity
contract DeployNonFungibleMemory is Script {
    function run() public {
        vm.startBroadcast();

        // Step 1: Deploy implementation (gets locked)
        NonFungibleMemory implementation = new NonFungibleMemory();

        // Step 2: Prepare initialization data
        bytes memory initData = abi.encodeCall(
            NonFungibleMemory.initialize,
            (0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266)
        );

        // Step 3: Deploy proxy (calls initialize during deployment)
        ERC1967Proxy proxy = new ERC1967Proxy(
            address(implementation),
            initData
        );

        // Step 4: Wrap for easier interaction
        NonFungibleMemory wrappedProxy = NonFungibleMemory(address(proxy));

        vm.stopBroadcast();
    }
}
```

---

## 🛠️ Cast Commands

### Deployment
```bash
forge script script/DeployNonfungibleMemory.s.sol \
  --rpc-url http://127.0.0.1:8545 \
  --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
  --broadcast
```

### Reading Contract State (cast call)
```bash
# Basic read
cast call [CONTRACT_ADDRESS] "functionName()" --rpc-url http://127.0.0.1:8545

# With return type for clean output
cast call [CONTRACT_ADDRESS] "owner()(address)" --rpc-url http://127.0.0.1:8545
```

### Writing to Contract (cast send)
```bash
cast send [CONTRACT_ADDRESS] \
  "functionName(paramType)" \
  paramValue \
  --rpc-url http://127.0.0.1:8545 \
  --private-key [PRIVATE_KEY]
```

### Cleaning Hex Output
```bash
# Address
cast call [ADDRESS] "owner()" --rpc-url [RPC] | cast --to-address

# String
cast call [ADDRESS] "name()" --rpc-url [RPC] | cast --to-ascii

# Number
cast call [ADDRESS] "totalSupply()" --rpc-url [RPC] | cast --to-dec
```

---

## 💡 Key Learning Moments

### 1. InvalidInitialization Error
**Attempt:** Call `initialize()` on implementation directly
**Result:** `Error: InvalidInitialization`
**Learning:** Implementation is locked by `_disableInitializers()` - this is a security feature!

### 2. Understanding abi.encodeCall
```solidity
bytes memory initData = abi.encodeCall(
    NonFungibleMemory.initialize,  // Function to call
    (owner_address)                 // Parameters
);
```
- Encodes function call into bytes
- Proxy uses this during deployment
- Creates: `[function_selector][encoded_params]`

### 3. Successfully Minting NFT
```bash
# Minted token ID 0 to account 0
cast send [PROXY_ADDRESS] "safeMint(address)" [TO_ADDRESS] --private-key [KEY]
```
**Event Emitted:** Transfer(address(0), account, tokenId)

### 4. Hex Padding in Outputs
- Ethereum uses 32-byte slots for everything
- Addresses (20 bytes) get 12 bytes of padding
- Makes raw output hard to read
- Use cast formatters for clean output

---

## 🎯 Practical Command Reference

### Complete Workflow
```bash
# 1. Start Anvil
anvil

# 2. Deploy contracts
forge script script/DeployNonfungibleMemory.s.sol --rpc-url http://127.0.0.1:8545 --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 --broadcast

# 3. Note proxy address from output
# Example: 0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0

# 4. Verify deployment
cast call [PROXY] "owner()(address)" --rpc-url http://127.0.0.1:8545
cast call [PROXY] "name()(string)" --rpc-url http://127.0.0.1:8545

# 5. Mint NFT
cast send [PROXY] "safeMint(address)" [YOUR_ADDRESS] --private-key [KEY] --rpc-url http://127.0.0.1:8545

# 6. Check ownership
cast call [PROXY] "ownerOf(uint256)" 0 --rpc-url http://127.0.0.1:8545
```

---

## 🐛 Troubleshooting

### Port Already in Use
```bash
# Find what's using port 8545
lsof -i:8545

# Kill by PID
kill [PID]
```

### Contract Not Initialized
- Make sure you're calling the PROXY address, not implementation
- Implementation will always fail with `InvalidInitialization`

### Hex Output Unreadable
- Add return type to cast call: `"functionName()(returnType)"`
- Use cast formatters: `--to-address`, `--to-ascii`, `--to-dec`

---

## 📚 Key Takeaways

1. **Upgradeable contracts need two parts:** Implementation (logic) + Proxy (state)
2. **Always interact with the proxy address**, never the implementation directly
3. **`_disableInitializers()`** is a security feature, not a bug
4. **Cast commands** differ: `call` for reading, `send` for writing
5. **Function signatures** tell the blockchain which function to execute
6. **Hex padding** is normal - use formatters for clean output

---

## 🚀 Next Steps

- [ ] Add PrivateMemory struct to NonFungibleMemory contract
- [ ] Implement custom minting logic for memory objects
- [ ] Learn about storage patterns and gas optimization
- [ ] Explore upgrade patterns for adding new functionality
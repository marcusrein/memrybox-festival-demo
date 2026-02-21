# Solidity & Foundry Flashcards

## 📚 Core Concepts (Cards 1-20)

### Card 1: Upgradeable Pattern
**Q:** Why can't you call `initialize()` directly on an implementation contract?
<details>
<summary>Answer</summary>

The constructor runs `_disableInitializers()` which locks the implementation. This prevents anyone from hijacking the implementation contract. You must call initialize through a proxy instead.
</details>

---

### Card 2: Cast Commands
**Q:** What's the difference between `cast call` and `cast send`?
<details>
<summary>Answer</summary>

- `cast call` = Read-only (view/pure functions), no gas cost, no transaction
- `cast send` = Write operation (state changes), costs gas, creates transaction, needs private key
</details>

---

### Card 3: Proxy Address
**Q:** You deployed implementation at `0x123...` and proxy at `0x456...`. Which address do users interact with?
<details>
<summary>Answer</summary>

Users interact with proxy address `0x456...`. The implementation is just a template - all state and user interactions happen through the proxy.
</details>

---

### Card 4: Function Encoding
**Q:** What does `abi.encodeCall(NonFungibleMemory.initialize, (ownerAddress))` create?
<details>
<summary>Answer</summary>

Creates bytes containing: `[function_selector][encoded_parameters]`. This tells the proxy which function to call during deployment. Example: `0x8129fc1c000000000000000000000000[address]`
</details>

---

### Card 5: Anvil Default
**Q:** What's Anvil's default port and first test account private key?
<details>
<summary>Answer</summary>

- Port: `8545`
- First private key: `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80`
- First address: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`
</details>

---

### Card 6: Deployment Script
**Q:** What do `vm.startBroadcast()` and `vm.stopBroadcast()` do?
<details>
<summary>Answer</summary>

They mark transaction boundaries in Foundry scripts. Everything between them gets sent to the blockchain. Without them, it's just a simulation.
</details>

---

### Card 7: Memory Location
**Q:** Why use `bytes memory initData` instead of `bytes storage initData`?
<details>
<summary>Answer</summary>

`memory` = temporary data during function execution (cheap). `storage` = permanent on-chain storage (expensive). Initialization data is only needed during deployment, so use memory.
</details>

---

### Card 8: Contract Creation
**Q:** What does `new NonFungibleMemory()` do in Solidity?
<details>
<summary>Answer</summary>

Deploys a new instance of the contract to the blockchain. Returns the deployed contract's address. Equivalent to deployment in other languages but creates on-chain bytecode.
</details>

---

### Card 9: Type Casting
**Q:** What does `NonFungibleMemory(address(proxy))` do?
<details>
<summary>Answer</summary>

Type casts the proxy address to be treated as NonFungibleMemory type. This allows calling NFT functions like `.owner()` on the proxy address, even though proxy is type ERC1967Proxy.
</details>

---

### Card 10: Error Debugging
**Q:** You get `InvalidInitialization` error. What's the most likely cause?
<details>
<summary>Answer</summary>

You're trying to initialize the implementation directly instead of through a proxy. The implementation is locked by `_disableInitializers()` in the constructor.
</details>

---

### Card 11: Clean Output
**Q:** Cast returns `0x000000000000000000000000f39fd6e51aad88f6f4ce6ab8827279cfffb92266`. How do you clean this?
<details>
<summary>Answer</summary>

Add return type to function signature: `cast call [address] "owner()(address)"` OR pipe to formatter: `cast call [address] "owner()" | cast --to-address`
</details>

---

### Card 12: NFT Event
**Q:** When minting NFT #0, what does `Transfer(0x0000..., 0xf39f..., 0)` mean?
<details>
<summary>Answer</summary>

- From: `0x0000...` (zero address = minting new token)
- To: `0xf39f...` (recipient address)
- TokenId: `0` (first NFT)

This is the standard ERC-721 Transfer event for minting.
</details>

---

### Card 13: Inheritance
**Q:** What does `contract NonFungibleMemory is Initializable, ERC721Upgradeable, OwnableUpgradeable` mean?
<details>
<summary>Answer</summary>

Multiple inheritance - the contract inherits functionality from all three parent contracts. Order matters for override resolution. Gets all functions/modifiers from parents.
</details>

---

### Card 14: Function Signature
**Q:** How would you call `safeMint(address to)` using cast?
<details>
<summary>Answer</summary>

```bash
cast send [PROXY_ADDRESS] "safeMint(address)" [TO_ADDRESS] --private-key [KEY] --rpc-url [RPC]
```
The signature must match exactly: function name + parameter types in parentheses.
</details>

---

### Card 15: Process Management
**Q:** How do you find and kill a stuck Anvil process?
<details>
<summary>Answer</summary>

```bash
ps aux | grep anvil     # Find process (note PID)
kill [PID]              # Kill specific process
# OR
lsof -ti:8545 | xargs kill  # Kill whatever's on port 8545
```
</details>

---

### Card 16: Proxy Pattern Purpose
**Q:** Why do upgradeable contracts need both implementation AND proxy?
<details>
<summary>Answer</summary>

- Implementation: Contains logic, can be replaced for upgrades, locked from direct use
- Proxy: Holds state/storage, delegates calls to implementation, provides stable address for users
- Separation allows upgrading logic without losing state
</details>

---

### Card 17: Storage vs Memory
**Q:** When would you use `storage` instead of `memory` for a variable?
<details>
<summary>Answer</summary>

Use `storage` when you need to permanently modify state variables on-chain. Use `memory` for temporary calculations or passing data within a transaction. Storage costs significantly more gas.
</details>

---

### Card 18: Reading Hex
**Q:** Cast returns `0x4e464d` for symbol(). What does this mean?
<details>
<summary>Answer</summary>

It's "NFM" encoded in hex. Each pair represents one ASCII character: 4E=N, 46=F, 4D=M. Use `cast --to-ascii` to decode.
</details>

---

### Card 19: Contract Verification
**Q:** After deployment, which 3 things should you verify about your proxy?
<details>
<summary>Answer</summary>

1. `owner()` - Confirms initialization worked and you're the owner
2. `name()` - Verifies ERC-721 was initialized with correct name
3. `symbol()` - Confirms token symbol was set properly
</details>

---

### Card 20: Common Mistake
**Q:** Your script deploys but users can't mint NFTs. You deployed only implementation. Why doesn't it work?
<details>
<summary>Answer</summary>

Implementation is locked by `_disableInitializers()` and was never initialized. Users need to interact with a proxy that:
1. Points to implementation for logic
2. Has been initialized with an owner
3. Maintains state/storage
</details>

---

## 📚 Advanced Concepts (Cards 21-40)

### Card 21: Modifier Order
**Q:** What's wrong with this function signature: `function mint() onlyOwner public returns(uint256)`?
<details>
<summary>Answer</summary>

Wrong modifier order! Visibility (`public`) must come before custom modifiers (`onlyOwner`). Correct: `function mint() public onlyOwner returns(uint256)`
</details>

---

### Card 22: Remappings
**Q:** What does `@openzeppelin/=lib/openzeppelin-contracts/` in remappings.txt do?
<details>
<summary>Answer</summary>

Maps the import path `@openzeppelin/` to the actual directory `lib/openzeppelin-contracts/`. Allows cleaner imports like `import "@openzeppelin/contracts/token/ERC721/ERC721.sol"` instead of relative paths.
</details>

---

### Card 23: Gas Reporting
**Q:** How do you see gas costs for each function in your tests?
<details>
<summary>Answer</summary>

```bash
forge test --gas-report
```
Shows gas usage for each function call in your tests. Useful for optimization.
</details>

---

### Card 24: Initialize Pattern
**Q:** Why does `initialize()` have the `initializer` modifier?
<details>
<summary>Answer</summary>

The `initializer` modifier ensures the function can only be called once, preventing re-initialization attacks. It's the upgradeable contract's equivalent of a constructor.
</details>

---

### Card 25: Script Execution
**Q:** What's the difference between `forge script` with and without `--broadcast`?
<details>
<summary>Answer</summary>

- Without `--broadcast`: Simulation only, no actual deployment
- With `--broadcast`: Real deployment to blockchain
Useful for testing scripts before spending gas.
</details>

---

### Card 26: Override Requirements
**Q:** When must you use the `override` keyword?
<details>
<summary>Answer</summary>

When implementing a function that exists in a parent contract. If multiple parents have the same function, specify all: `override(Parent1, Parent2)`. Must match parent's mutability (view, pure, etc).
</details>

---

### Card 27: Console Logging
**Q:** Where does `console.log()` output appear in Foundry scripts?
<details>
<summary>Answer</summary>

In the terminal when running `forge script`. Only works during development/testing, not in deployed contracts. Imported from `forge-std/Script.sol`.
</details>

---

### Card 28: Private Key Safety
**Q:** You accidentally commit a private key to GitHub. What should you do?
<details>
<summary>Answer</summary>

1. Immediately transfer all funds to a new wallet
2. Never use that private key again
3. Use environment variables or .env files (git-ignored) in the future
4. For production, use hardware wallets or secure key management
</details>

---

### Card 29: Transaction Info
**Q:** What does `blockNumber: 3` mean in your cast send output?
<details>
<summary>Answer</summary>

Your transaction was included in block #3 on the local Anvil chain. Anvil starts at block 0, so this was the 4th block. Each transaction creates a new block in Anvil by default.
</details>

---

### Card 30: State Mutability
**Q:** Rank these from cheapest to most expensive gas: `view`, `pure`, `payable`, regular function
<details>
<summary>Answer</summary>

1. `pure` - No state access (cheapest/free to call)
2. `view` - Read-only state (free to call)
3. Regular function - Can modify state (costs gas)
4. `payable` - Same as regular but can receive ETH
</details>

---

### Card 31: Forge Build
**Q:** What does `forge build` create and where?
<details>
<summary>Answer</summary>

Creates compiled contracts in `out/` directory. Each contract gets:
- `.json` file with ABI and bytecode
- Used by deployment scripts and tests
- Git-ignored by default
</details>

---

### Card 32: Virtual Keyword
**Q:** When should a function be marked `virtual`?
<details>
<summary>Answer</summary>

When you expect child contracts might want to override it. Without `virtual`, the function is final and can't be overridden. Common in base contracts and abstract contracts.
</details>

---

### Card 33: Contract Size
**Q:** You get "Contract too large" error. What's the limit and how do you fix it?
<details>
<summary>Answer</summary>

Limit: 24KB (24,576 bytes) of deployed bytecode. Solutions:
- Split into multiple contracts
- Use libraries for shared logic
- Optimize code/remove unused functions
- Use proxy pattern (logic in separate contract)
</details>

---

### Card 34: Function Selector
**Q:** What does `cast sig "transfer(address,uint256)"` return?
<details>
<summary>Answer</summary>

Returns the 4-byte function selector (first 4 bytes of keccak256 hash). Example: `0xa9059cbb`. This is what actually gets sent to identify which function to call.
</details>

---

### Card 35: Anvil Accounts
**Q:** How many test accounts does Anvil provide and how much ETH each?
<details>
<summary>Answer</summary>

10 accounts, each with 10,000 ETH. Same addresses and private keys every time (deterministic). All derived from the mnemonic: "test test test test test test test test test test test junk"
</details>

---

### Card 36: Proxy Types
**Q:** What's special about ERC1967Proxy compared to other proxy types?
<details>
<summary>Answer</summary>

ERC1967 standardizes storage slots for implementation address and admin. Prevents storage collision. Uses specific slots:
- Implementation: `0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc`
- Admin: `0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103`
</details>

---

### Card 37: Git Submodules
**Q:** You run `forge install OpenZeppelin/openzeppelin-contracts`. What happens to git?
<details>
<summary>Answer</summary>

By default, adds as git submodule (separate git repository). Creates entry in `.gitmodules`. Can cause multiple repository tracking. Use `--no-git` flag or remove `.git` directories to avoid this.
</details>

---

### Card 38: Error Types
**Q:** What's more gas efficient: `require(msg.sender == owner, "Not owner")` or custom errors?
<details>
<summary>Answer</summary>

Custom errors are more gas efficient:
```solidity
error NotOwner();
if(msg.sender != owner) revert NotOwner();
```
Saves gas because error strings aren't stored on-chain.
</details>

---

### Card 39: Block Info
**Q:** In Anvil, what's the default block time and gas limit?
<details>
<summary>Answer</summary>

- Block time: Instant (new block with each transaction)
- Gas limit: 30,000,000
- Can be configured with flags: `anvil --block-time 12 --gas-limit 8000000`
</details>

---

### Card 40: Import Resolution
**Q:** Your imports show red squiggly lines in VS Code but `forge build` works. Why?
<details>
<summary>Answer</summary>

VS Code's Solidity extension doesn't understand Foundry's remappings. The code compiles fine because Foundry reads `remappings.txt`. It's an IDE issue, not a code issue. Can configure VS Code settings to recognize remappings.
</details>

---

## 📚 Structs & Storage Concepts (Cards 41-55)

### Card 41: Storage Slots
**Q:** What is a storage slot in Ethereum?
<details>
<summary>Answer</summary>

A 32-byte (256-bit) space in permanent contract storage. Each slot costs ~20,000 gas to write initially, ~5,000 gas to update. Variables are packed into slots to optimize gas usage.
</details>

---

### Card 42: Struct Packing
**Q:** How many storage slots does this struct use?
```solidity
struct Example {
    uint256 a;     // 32 bytes
    address b;     // 20 bytes
    bool c;        // 1 byte
    uint128 d;     // 16 bytes
}
```
<details>
<summary>Answer</summary>

3 slots:
- Slot 0: `a` (32 bytes, full slot)
- Slot 1: `b` (20 bytes) + `c` (1 byte) + 11 bytes unused
- Slot 2: `d` (16 bytes) + 16 bytes unused

Could be optimized to 2 slots by reordering fields.
</details>

---

### Card 43: bytes32 vs string
**Q:** For storing a hash, why choose `bytes32` over `string`?
<details>
<summary>Answer</summary>

- `bytes32`: Fixed 32 bytes, 1 storage slot, predictable gas cost
- `string`: Dynamic storage, multiple slots, variable gas cost
- Hash values are always 32 bytes, so `bytes32` is more efficient
</details>

---

### Card 44: Gas Optimization
**Q:** This struct costs 6 storage slots. How can you optimize it to 5?
```solidity
struct Memory {
    bytes32 hash;        // 32 bytes
    address creator;     // 20 bytes
    uint256 timestamp;   // 32 bytes
    bool encrypted;      // 1 byte
}
```
<details>
<summary>Answer</summary>

Change `uint256 timestamp` to `uint32 timestamp`:
- Slot 0: `hash` (32 bytes)
- Slot 1: `creator` (20 bytes) + `encrypted` (1 byte) + `timestamp` (4 bytes) + 7 bytes unused
- Saves 1 slot = ~15,000 gas per struct
</details>

---

### Card 45: Mapping Default Values
**Q:** What happens when you read from a mapping key that doesn't exist?
<details>
<summary>Answer</summary>

Returns the default value for that type:
- `address`: `address(0)`
- `uint256`: `0`
- `bool`: `false`
- `bytes32`: `0x000...000`
- Custom structs: All fields set to their default values
</details>

---

### Card 46: Private Mappings
**Q:** If a mapping is marked `private`, can external users still read it?
<details>
<summary>Answer</summary>

Yes! `private` only affects Solidity function calls. Anyone can read storage directly using tools like `eth_getStorageAt`. True privacy requires encryption, not visibility modifiers.
</details>

---

### Card 47: Storage Location Keywords
**Q:** What's the difference between `storage`, `memory`, and `calldata`?
<details>
<summary>Answer</summary>

- `storage`: Points to state variables on blockchain (persistent, expensive)
- `memory`: Temporary during function execution (cheaper)
- `calldata`: Read-only function parameters (cheapest, cannot modify)
</details>

---

### Card 48: Struct Memory Pattern
**Q:** Which is more gas efficient?
```solidity
// A
function getCreator(uint256 id) external view returns (address) {
    return memories[id].creator;
}

// B
function getCreator(uint256 id) external view returns (address) {
    PrivateMemory storage mem = memories[id];
    return mem.creator;
}
```
<details>
<summary>Answer</summary>

Both are identical for single reads. Pattern B becomes more efficient when accessing multiple fields from the same struct, as it only calculates storage location once.
</details>

---

### Card 49: Enum vs Bool
**Q:** When should you use `enum` instead of `bool` for state flags?
<details>
<summary>Answer</summary>

Use `enum` when you might need more than 2 states in the future:
```solidity
// Extensible
enum EncryptionLevel { NONE, BASIC, THRESHOLD }

// Limited
bool isEncrypted;
```
Enums cost the same gas as `uint8` but are more semantic.
</details>

---

### Card 50: Array Storage Costs
**Q:** Why are dynamic arrays expensive in structs?
<details>
<summary>Answer</summary>

Dynamic arrays store:
1. Length in the struct slot
2. Elements in separate storage locations (calculated via `keccak256`)
3. Each element access requires hash calculation + storage read
4. Modifying length costs additional gas for storage updates
</details>

---

### Card 51: Function Mutability
**Q:** When must you use `view` instead of `pure`?
<details>
<summary>Answer</summary>

Use `view` when reading blockchain state:
- Reading storage variables
- Reading mappings
- Accessing `block.timestamp`, `msg.sender`
- Calling other view/pure functions

Use `pure` only when using just function parameters and constants.
</details>

---

### Card 52: Type Optimization
**Q:** You need to store a Unix timestamp. Which type saves the most gas?
<details>
<summary>Answer</summary>

`uint32` - stores timestamps until year 2106, uses only 4 bytes instead of 32. Can pack with other small types in same storage slot. `uint64` if you need timestamps beyond 2106.
</details>

---

### Card 53: Existence Checking
**Q:** How do you check if a mapping entry exists?
<details>
<summary>Answer</summary>

Check a non-default field:
```solidity
// Good
if (memories[tokenId].creator != address(0)) {
    // Entry exists
}

// Bad - no way to distinguish unset from intentionally false
if (memories[tokenId].isEncrypted) { ... }
```
</details>

---

### Card 54: Gas Cost Comparison
**Q:** Rank these operations from cheapest to most expensive gas:
- Reading packed bool
- Reading uint256
- Writing new uint256
- Updating existing uint256
<details>
<summary>Answer</summary>

1. Reading packed bool (~200 gas, warm slot)
2. Reading uint256 (~200 gas, warm slot)
3. Updating existing uint256 (~5,000 gas)
4. Writing new uint256 (~20,000 gas)

Reading costs are similar, writing costs vary dramatically.
</details>

---

### Card 55: Struct Design Best Practice
**Q:** What's wrong with this struct design?
```solidity
struct BadMemory {
    string title;
    uint256 timestamp;
    bool encrypted;
    address creator;
    string description;
}
```
<details>
<summary>Answer</summary>

Issues:
1. Dynamic strings (`title`, `description`) are expensive
2. Poor packing - `bool` and `address` could share slot with `uint32` timestamp
3. No gas optimization considerations

Better: Use `bytes32` for fixed data, pack small types together.
</details>

---

## 🚀 Cross-Chain Integration (Cards 56-65)

### Card 56: Event Parsing for Token IDs
**Q:** Your contract emits Transfer events but `contract.interface.parseLog()` fails. How do you extract the token ID?
<details>
<summary>Answer</summary>

Manually parse the Transfer event signature:
```typescript
// Transfer event signature: 0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef
for (const log of receipt.logs) {
  if (log.topics[0] === '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef') {
    const tokenIdHex = log.topics[3]; // tokenId is 3rd indexed parameter
    return BigInt(tokenIdHex);
  }
}
```
</details>

---

### Card 57: Mock vs Real API Strategy
**Q:** How do you structure code to seamlessly switch between mock APIs and real APIs?
<details>
<summary>Answer</summary>

Use conditional client initialization:
```typescript
class MemryBoxCore {
  private walrusClient: WalrusClient | null = null;
  private mockWalrusClient: MockWalrusClient;
  private useMockClients: boolean;

  constructor(suiPrivateKey?: string) {
    this.mockWalrusClient = new MockWalrusClientImpl();
    this.useMockClients = !suiPrivateKey || suiPrivateKey === 'placeholder';

    if (!this.useMockClients) {
      this.walrusClient = new WalrusClient(config);
    }
  }
}
```
</details>

---

### Card 58: Cross-Chain Access Control
**Q:** How do you integrate smart contract permissions with decentralized storage decryption?
<details>
<summary>Answer</summary>

Check smart contract during decryption:
```typescript
async decrypt(encryptedData: Buffer, userAddress: string, tokenId?: string, contract?: any) {
  // Check original policy
  let isAllowed = policy.allowedDecryptors.includes(userAddress);

  // If not in original policy, check smart contract for granted access
  if (!isAllowed && tokenId && contract) {
    isAllowed = await contract.canAccessMemory(tokenId, userAddress);
  }

  if (!isAllowed) throw new Error('Access denied');
}
```
</details>

---

### Card 59: Shared Mock Storage
**Q:** Why do mock storage systems need shared state between different instances?
<details>
<summary>Answer</summary>

To simulate persistent decentralized storage:
```typescript
// Shared storage outside class (simulates permanent storage)
const sharedMockStorage = new Map<string, Buffer>();

class MockWalrusClient {
  async store(data: Buffer): Promise<string> {
    const blobId = ethers.keccak256(data);
    sharedMockStorage.set(blobId, data); // Persists across instances
    return blobId;
  }
}
```
Without shared state, data uploaded in one test disappears in another test.
</details>

---

### Card 60: EVM + Sui Coordination Pattern
**Q:** How do you coordinate between EVM smart contracts and Sui-based storage (Walrus/Seal)?
<details>
<summary>Answer</summary>

Use a TypeScript coordination layer:
```typescript
// 1. Encrypt with Seal (Sui-based)
const encryptedData = await sealClient.encrypt(fileBuffer, policy);

// 2. Store on Walrus (Sui-based)
const blobId = await walrusClient.store(encryptedData);

// 3. Mint NFT on EVM with reference
const tx = await evmContract.mintMemory(blobId, qrHash, locationHash, accessType);

// Cross-chain coordination through off-chain TypeScript layer
```
</details>

---

### Card 61: Gas-Optimized Blob ID Storage
**Q:** Your mock returns 20-byte hash but smart contract expects bytes32. How do you fix this?
<details>
<summary>Answer</summary>

Use full 32-byte hash for smart contract compatibility:
```typescript
// Wrong: 20-byte hash
const blobId = ethers.keccak256(data).slice(0, 42); // Truncated

// Right: 32-byte hash
const blobId = ethers.keccak256(data); // Full hash

// Smart contract expects bytes32 (32 bytes)
function mintMemory(bytes32 walrusEncryptedId, ...) external
```
</details>

---

### Card 62: Multi-Client Fallback Strategy
**Q:** How do you design a system that gracefully falls back from real APIs to mocks?
<details>
<summary>Answer</summary>

Initialize both, use flag to switch:
```typescript
private async initializeRealClients(privateKey: string) {
  try {
    this.walrusClient = new WalrusClient(config);
    this.sealClient = new SealClient(config);
    console.log('✅ Real clients initialized');
  } catch (error) {
    console.warn('⚠️ Failed to initialize, falling back to mocks');
    this.useMockClients = true;
  }
}
```
</details>

---

### Card 63: Cross-Chain Privacy Architecture
**Q:** Where should encryption happen in a cross-chain privacy system (EVM + Sui)?
<details>
<summary>Answer</summary>

**Client-side encryption, cross-chain coordination**:
- **Layer 1**: Client encrypts with Seal SDK (Sui-based)
- **Layer 2**: Store encrypted data on Walrus (Sui-based)
- **Layer 3**: EVM contract stores references + access control
- **Layer 4**: Client coordinates decryption through both chains

Smart contracts store metadata, never plaintext content.
</details>

---

### Card 64: Dynamic Access Granting Pattern
**Q:** How do you implement dynamic access granting that works with encrypted storage?
<details>
<summary>Answer</summary>

Update smart contract, check during decryption:
```solidity
// Smart contract side
function grantAccess(uint256 tokenId, address viewer) external onlyOwner {
  memories[tokenId].allowedViewers.push(viewer);
}

// Decryption side
if (!originalPolicy.includes(user)) {
  // Check if access was granted via smart contract
  const hasAccess = await contract.canAccessMemory(tokenId, user);
  if (!hasAccess) throw new Error('Access denied');
}
```
</details>

---

### Card 65: Production Readiness Validation
**Q:** What tests prove a cross-chain prototype is ready for production?
<details>
<summary>Answer</summary>

**4-Phase End-to-End Test**:
1. **Upload Phase**: File → Encrypt → Store → Mint NFT
2. **Access Control Phase**: Test creator/family/unauthorized access
3. **QR Validation Phase**: Test valid/invalid QR codes
4. **Dynamic Access Phase**: Grant access → verify retrieval works

Must test complete workflow, not just individual components.
</details>

---

## 📱 TypeScript Integration (Cards 66-75)

### Card 66: ethers.js Contract Interaction
**Q:** How do you properly initialize an ethers.js contract with a signer for transactions?
<details>
<summary>Answer</summary>

```typescript
// Initialize provider and signer
const provider = new ethers.JsonRpcProvider(rpcUrl);
const signer = new ethers.Wallet(privateKey, provider);

// Create contract instance with signer for transactions
const contract = new ethers.Contract(contractAddress, ABI, signer);

// Now can call state-changing functions
const tx = await contract.mintMemory(blobId, qrHash, locationHash, accessType);
```
</details>

---

### Card 67: Buffer vs Uint8Array Conversion
**Q:** How do you convert between Node.js Buffer and JavaScript Uint8Array for crypto libraries?
<details>
<summary>Answer</summary>

```typescript
// Buffer to Uint8Array (for crypto libraries)
const uint8Array = new Uint8Array(buffer);

// Uint8Array to Buffer (from crypto libraries)
const buffer = Buffer.from(uint8Array);

// File reading returns Buffer
const fileBuffer = fs.readFileSync(filePath);

// Crypto libraries expect Uint8Array
const result = await sealClient.encrypt(new Uint8Array(fileBuffer), policy);
```
</details>

---

### Card 68: Environment Configuration Pattern
**Q:** How do you structure environment configuration for multi-chain applications?
<details>
<summary>Answer</summary>

```typescript
// .env structure
RPC_URL=http://127.0.0.1:8545          // EVM chain
PRIVATE_KEY=0x...                       // EVM private key
NFM_CONTRACT_ADDRESS=0x...              // Deployed EVM contract

SUI_PRIVATE_KEY=...                     // Sui private key (base64)
WALRUS_NETWORK=testnet                  // Walrus configuration
SEAL_NETWORK=testnet                    // Seal configuration

// Code
const memryBox = new MemryBoxCore(
  process.env.RPC_URL!,
  process.env.PRIVATE_KEY!,
  process.env.NFM_CONTRACT_ADDRESS!,
  process.env.SUI_PRIVATE_KEY  // Optional for mock fallback
);
```
</details>

---

### Card 69: Async Workflow Coordination
**Q:** How do you coordinate a complex async workflow across multiple systems?
<details>
<summary>Answer</summary>

```typescript
async uploadMemory(filePath: string, familyMembers: string[]) {
  // 1. Read file
  const fileBuffer = fs.readFileSync(filePath);

  // 2. Encrypt (async)
  const encryptedData = await this.sealClient.encrypt(fileBuffer, policy);

  // 3. Store (async)
  const blobId = await this.walrusClient.store(encryptedData);

  // 4. Generate QR
  const qrCode = this.generateQRCode(blobId);

  // 5. Mint NFT (async)
  const tx = await this.contract.mintMemory(blobId, qrHash, locationHash, 0);
  const receipt = await tx.wait();

  // Return complete result
  return { tokenId, blobId, qrCode, txHash: receipt.hash };
}
```
</details>

---

### Card 70: Error Handling in Multi-System Workflows
**Q:** How do you handle errors gracefully in complex multi-system workflows?
<details>
<summary>Answer</summary>

```typescript
try {
  const encryptedData = await this.sealClient.encrypt(fileBuffer, policy);
  const blobId = await this.walrusClient.store(encryptedData);
  const tx = await this.contract.mintMemory(blobId, qrHash, locationHash, 0);
} catch (error) {
  if (error instanceof Error && error.message.includes('Access denied')) {
    console.log('❌ Access denied (expected for unauthorized users)');
  } else {
    console.log(`❌ Upload failed: ${error}`);
    throw error; // Re-throw unexpected errors
  }
}
```
</details>

---

## 📖 Study Tips

1. **Active Recall**: Try to answer without looking, then check
2. **Spaced Repetition**: Review cards at increasing intervals
3. **Practice**: Write deployment scripts from memory
4. **Build**: Create variations of what you learned
5. **Teach**: Explain concepts to others (or rubber duck)

**Bonus Challenge**: Try writing your own deployment script from memory, then check against your notes! 🚀

## 🎉 Prototype Achievement Unlocked!

You've successfully built a working cross-chain MemryBox prototype! These flashcards now include real patterns from production code. Keep building! 🚀
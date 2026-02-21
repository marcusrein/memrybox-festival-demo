// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/MemryBoxEscrow.sol";

contract DeployScript is Script {
    function run() external {
        // Get deployer private key from env
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address feeRecipient = vm.envAddress("FEE_RECIPIENT");

        vm.startBroadcast(deployerPrivateKey);

        // Deploy the escrow contract
        MemryBoxEscrow escrow = new MemryBoxEscrow(feeRecipient);

        console.log("MemryBoxEscrow deployed at:", address(escrow));
        console.log("Owner:", escrow.owner());
        console.log("Fee Recipient:", escrow.feeRecipient());

        vm.stopBroadcast();
    }
}

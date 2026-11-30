
const fs = require("fs");
const path = require("path");
const { ethers, network, artifacts } = require("hardhat");

async function main() {

    const [deployer] = await ethers.getSigners();

    console.log("Deploying ReliefFund...");
    console.log("Network:", network.name);
    console.log("Admin address:", deployer.address);

    const ReliefFund =
        await ethers.getContractFactory("ReliefFund");

    const reliefFund = await ReliefFund.deploy();

    await reliefFund.waitForDeployment();

    const address = await reliefFund.getAddress();
    const receipt = await reliefFund.deploymentTransaction().wait();
    const { chainId } = await ethers.provider.getNetwork();

    console.log("ReliefFund deployed successfully!");
    console.log("Contract Address:", address);

    // Export ABI + deployment info to the React app so the frontend never
    // relies on a hand-copied address.
    const outDir = path.join(__dirname, "..", "src", "contract");
    const artifact = await artifacts.readArtifact("ReliefFund");

    fs.writeFileSync(
        path.join(outDir, "ReliefFund.json"),
        JSON.stringify(artifact, null, 2)
    );

    fs.writeFileSync(
        path.join(outDir, "deployment.json"),
        JSON.stringify({
            network: network.name,
            chainId: Number(chainId),
            address,
            admin: deployer.address,
            deployBlock: receipt.blockNumber,
            deployTx: receipt.hash,
            deployedAt: new Date().toISOString()
        }, null, 2)
    );

    console.log("Frontend config written to src/contract/deployment.json");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
